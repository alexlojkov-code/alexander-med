// Журнал: кто, что и когда менял в админке (последние 300 действий).
import { requireAdmin } from '@/server/auth';
import { q } from '@/server/db';
import { formatInstantRu } from '@/core/time';
import { A, Empty, PageHead } from '@/admin/ui';

const ACTION: Record<string, string> = {
  create: 'создал', update: 'изменил', delete: 'удалил', status: 'сменил статус', reschedule: 'перенёс', payment: 'принял оплату',
  archive: 'перенёс в архив', restore: 'вернул из архива', enable: 'включил доступ', disable: 'отключил доступ', reset_password: 'сменил пароль',
};
const ENTITY: Record<string, string> = {
  appointment: 'запись', patient: 'пациента', doctor: 'врача', schedule: 'график', doctor_procedures: 'процедуры врача',
  schedule_exception: 'исключение в графике', procedure: 'процедуру', expense: 'расход', expense_category: 'категорию расходов',
  admin: 'сотрудника', settings: 'настройки записи',
};

export default async function LogPage() {
  await requireAdmin('owner');
  const rows = await q<{ id: number; created_at: Date; action: string; entity: string; entity_id: string | null; who: string | null; diff: unknown }>(
    `SELECT l.id, l.created_at, l.action, l.entity, l.entity_id, a.full_name AS who, l.diff FROM audit_log l
     LEFT JOIN admins a ON a.id = l.admin_id ORDER BY l.created_at DESC LIMIT 300`,
  );
  return (
    <>
      <PageHead title="Журнал действий" />
      {rows.length === 0 ? (
        <Empty title="Действий пока нет">Здесь появится каждое изменение в админке: кто, что и когда сделал.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Когда</th><th>Кто</th><th>Что сделал</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{formatInstantRu(r.created_at)}</td>
                  <td>{r.who ?? 'Система или бот'}</td>
                  <td>
                    {ACTION[r.action] ?? r.action} {ENTITY[r.entity] ?? r.entity}
                    {r.entity === 'appointment' && r.entity_id ? <> <A href={`/zapis/${r.entity_id}`}>№ {r.entity_id}</A></> : null}
                    {r.entity === 'doctor' && r.entity_id ? <> <A href={`/doctors/${r.entity_id}`}>№ {r.entity_id}</A></> : null}
                    {r.entity === 'patient' && r.entity_id ? <> <A href={`/patients/${r.entity_id}`}>№ {r.entity_id}</A></> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
