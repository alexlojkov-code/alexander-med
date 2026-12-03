// «День»: колонки — врачи, в колонке — сетка приёма врача: записи и свободные окна.
import { daySchedule } from '@/server/booking';
import { one, q } from '@/server/db';
import { gridSlots } from '@/core/slots';
import { addDays, dateKeyOf, formatDateRu, isDateKey, minutesOf, toInstant, todayKey } from '@/core/time';
import { A, Empty, Flash, PageHead, StatusBadge, sp, type SP } from '@/admin/ui';
import { hhmm, money } from '@/admin/labels';

type Ap = {
  id: number;
  doctor_id: number;
  starts_at: Date;
  ends_at: Date;
  status: string;
  patient: string;
  procedure: string;
};

export default async function DayPage({ searchParams }: { searchParams: SP }) {
  const s = await searchParams;
  const today = todayKey();
  const date = isDateKey(sp(s.date)) ? sp(s.date) : today;
  const from = toInstant(date, 0);
  const to = toInstant(date, 24 * 60);
  const nowMin = dateKeyOf(new Date()) === date ? minutesOf(new Date()) : date < today ? 24 * 60 : -1;

  const [doctors, aps, paid] = await Promise.all([
    q<{ id: number; full_name: string; specialty: string; session_minutes: number }>(
      'SELECT id, full_name, specialty, session_minutes FROM doctors WHERE archived_at IS NULL ORDER BY sort, id',
    ),
    q<Ap>(
      `SELECT a.id, a.doctor_id, a.starts_at, a.ends_at, a.status, p.full_name AS patient, pr.name AS procedure
       FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN procedures pr ON pr.id = a.procedure_id
       WHERE a.starts_at >= $1 AND a.starts_at < $2 ORDER BY a.starts_at`,
      [from, to],
    ),
    one<{ sum: number }>('SELECT COALESCE(sum(amount_uzs), 0)::bigint AS sum FROM payments WHERE paid_at >= $1 AND paid_at < $2', [from, to]),
  ]);

  const active = aps.filter((a) => a.status !== 'cancelled');
  const columns = await Promise.all(
    doctors.map(async (d) => {
      const [sched, exc] = await Promise.all([
        daySchedule(d.id, date),
        one<{ note: string }>('SELECT note FROM schedule_exceptions WHERE doctor_id = $1 AND date = $2', [d.id, date]),
      ]);
      const mine = active.filter((a) => a.doctor_id === d.id).map((a) => ({ ...a, s: minutesOf(a.starts_at), e: minutesOf(a.ends_at) }));
      const free = sched
        ? gridSlots(sched, d.session_minutes).filter((g) => !mine.some((a) => a.s < g.end && g.start < a.e))
        : [];
      const rows = [
        ...mine.map((a) => ({ kind: 'ap' as const, at: a.s, ap: a })),
        ...free.map((g) => ({ kind: 'free' as const, at: g.start, past: g.start < nowMin })),
      ].sort((x, y) => x.at - y.at);
      return { d, sched, note: exc?.note, rows, count: mine.length };
    }),
  );

  const done = aps.filter((a) => a.status === 'completed').length;
  const noShow = aps.filter((a) => a.status === 'no_show').length;
  const cancelled = aps.filter((a) => a.status === 'cancelled').length;

  return (
    <>
      <PageHead title={`${date === today ? 'Сегодня' : date === addDays(today, 1) ? 'Завтра' : 'День'}: ${formatDateRu(date)}`}>
        <A href={`/?date=${addDays(date, -1)}`} className="btn btn--ghost">
          Предыдущий день
        </A>
        {date !== today && (
          <A href="/" className="btn btn--ghost">
            Сегодня
          </A>
        )}
        <A href={`/?date=${addDays(date, 1)}`} className="btn btn--ghost">
          Следующий день
        </A>
        <form className="inline-form">
          <label className="visually-hidden" htmlFor="day-pick">
            Перейти к дате
          </label>
          <input id="day-pick" type="date" name="date" defaultValue={date} />
          <button className="btn btn--ghost">Открыть</button>
        </form>
      </PageHead>
      <Flash ok={sp(s.ok)} error={sp(s.error)} />

      <dl className="stats">
        <div><dt>Записей</dt><dd>{active.length}</dd></div>
        <div><dt>Приём завершён</dt><dd>{done}</dd></div>
        <div><dt>Не пришли</dt><dd>{noShow}</dd></div>
        <div><dt>Отменено</dt><dd>{cancelled}</dd></div>
        <div><dt>Оплачено за день</dt><dd>{money(paid?.sum)}</dd></div>
      </dl>

      {doctors.length === 0 ? (
        <Empty title="В клинике пока нет врачей">
          Добавьте врача в разделе <A href="/doctors">«Врачи и график»</A> — после этого здесь появится расписание.
        </Empty>
      ) : (
        <div className="day">
          {columns.map(({ d, sched, note, rows, count }) => (
            <section key={d.id} className="day__col" aria-labelledby={`doc-${d.id}`}>
              <header className="day__head">
                <h2 id={`doc-${d.id}`}>{d.full_name}</h2>
                <p>
                  {d.specialty}, приём {d.session_minutes} мин
                  {sched ? `, ${hhmm(sched.start)}–${hhmm(sched.end)}` : ''}
                </p>
                <p className="day__count">Записей: {count}</p>
              </header>
              {!sched ? (
                <p className="day__off">{note ? `Не принимает: ${note}` : 'Не принимает в этот день'}</p>
              ) : rows.length === 0 ? (
                <p className="day__off">Нет приёма</p>
              ) : (
                <ul className="day__list">
                  {rows.map((r) =>
                    r.kind === 'ap' ? (
                      <li key={`a${r.ap.id}`}>
                        <A href={`/zapis/${r.ap.id}`} className={`slot slot--${r.ap.status}`}>
                          <span className="slot__time num">
                            {hhmm(r.ap.s)}–{hhmm(r.ap.e)}
                          </span>
                          <span className="slot__who">{r.ap.patient}</span>
                          <span className="slot__what">{r.ap.procedure}</span>
                          <StatusBadge status={r.ap.status} />
                        </A>
                      </li>
                    ) : r.past ? (
                      <li key={`f${r.at}`} className="slot slot--gone">
                        <span className="slot__time num">{hhmm(r.at)}</span>
                        <span>Время прошло</span>
                      </li>
                    ) : (
                      <li key={`f${r.at}`}>
                        <A href={`/zapis/new?doctor=${d.id}&date=${date}&time=${hhmm(r.at)}`} className="slot slot--free">
                          <span className="slot__time num">{hhmm(r.at)}</span>
                          <span>Свободно — записать</span>
                        </A>
                      </li>
                    ),
                  )}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}
    </>
  );
}
