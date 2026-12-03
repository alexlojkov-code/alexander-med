import { requireAdmin } from '@/server/auth';
import { settingNumber } from '@/server/booking';
import { saveSettingsAction } from '@/server/actions';
import { Flash, PageHead, sp, type SP } from '@/admin/ui';

export default async function SettingsPage({ searchParams }: { searchParams: SP }) {
  await requireAdmin('owner');
  const s = await searchParams;
  const [horizon, lead, cancel] = await Promise.all([
    settingNumber('booking_horizon_days', 14),
    settingNumber('min_lead_minutes', 60),
    settingNumber('cancel_hours_before', 3),
  ]);
  return (
    <>
      <PageHead title="Настройки записи" />
      <Flash ok={sp(s.ok)} error={sp(s.error)} />
      <form action={saveSettingsAction} className="card form-grid">
        <label className="field">
          <span>На сколько дней вперёд открыта запись</span>
          <input type="number" name="booking_horizon_days" min={1} max={90} defaultValue={horizon} required />
          <small>Пациент в боте видит свободное время только в пределах этого срока.</small>
        </label>
        <label className="field">
          <span>Минимум минут до начала приёма</span>
          <input type="number" name="min_lead_minutes" min={0} max={1440} step={15} defaultValue={lead} required />
          <small>Чтобы никто не записался на время, до которого осталось 5 минут.</small>
        </label>
        <label className="field">
          <span>За сколько часов пациент может отменить запись сам</span>
          <input type="number" name="cancel_hours_before" min={0} max={72} defaultValue={cancel} required />
          <small>Позже — только через регистратуру.</small>
        </label>
        <div className="form-grid__wide form-actions"><button className="btn btn--primary">Сохранить настройки</button></div>
      </form>
    </>
  );
}
