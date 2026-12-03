// Выгрузка записей за период в CSV (открывается в Excel: разделитель «;», UTF-8 с BOM).
import { NextResponse } from 'next/server';
import { currentAdmin } from '@/server/auth';
import { q } from '@/server/db';
import { dateKeyOf, minutesOf } from '@/core/time';
import { METHOD_LABEL, SOURCE_LABEL, STATUS_LABEL, hhmm } from '@/admin/labels';
import { period } from '@/admin/period';

const cell = (v: unknown) => {
  const s = String(v ?? '');
  // Защита от формул в Excel: ячейка не должна начинаться с = + - @
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[;"\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export async function GET(req: Request, { params }: { params: Promise<{ adminPath: string }> }) {
  const { adminPath } = await params;
  const admin = await currentAdmin();
  if (!process.env.ADMIN_PATH || adminPath !== process.env.ADMIN_PATH || !admin || admin.role !== 'owner') {
    return new NextResponse('Not found', { status: 404 });
  }
  const url = new URL(req.url);
  const p = period(url.searchParams.get('from') ?? '', url.searchParams.get('to') ?? '');
  const rows = await q<{ id: number; starts_at: Date; doctor: string; procedure: string; patient: string; phone: string; status: string; source: string; price_uzs: number; paid: number; methods: string | null }>(
    `SELECT a.id, a.starts_at, d.full_name AS doctor, pr.name AS procedure, pt.full_name AS patient, pt.phone, a.status, a.source, a.price_uzs,
       COALESCE((SELECT sum(amount_uzs) FROM payments WHERE appointment_id = a.id), 0)::bigint AS paid,
       (SELECT string_agg(DISTINCT method::text, ',') FROM payments WHERE appointment_id = a.id) AS methods
     FROM appointments a JOIN doctors d ON d.id = a.doctor_id JOIN procedures pr ON pr.id = a.procedure_id JOIN patients pt ON pt.id = a.patient_id
     WHERE a.starts_at >= $1 AND a.starts_at < $2 ORDER BY a.starts_at`,
    [p.fromAt, p.toAt],
  );
  const head = ['№', 'Дата', 'Время', 'Врач', 'Процедура', 'Пациент', 'Телефон', 'Статус', 'Откуда', 'Цена', 'Оплачено', 'Способ оплаты'];
  const lines = rows.map((r) =>
    [
      r.id, dateKeyOf(r.starts_at), hhmm(minutesOf(r.starts_at)), r.doctor, r.procedure, r.patient, r.phone,
      STATUS_LABEL[r.status], SOURCE_LABEL[r.source], r.price_uzs, r.paid,
      (r.methods ?? '').split(',').filter(Boolean).map((m) => METHOD_LABEL[m]).join(', '),
    ].map(cell).join(';'),
  );
  const body = '﻿' + [head.join(';'), ...lines].join('\r\n');
  return new NextResponse(body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="alexander-med-zapisi-${p.from}_${p.to}.csv"`,
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  });
}
