// Статичные секции: процедуры и цены (день), как проходит визит, контакты (вечер).
import { clinic, doctors, formatPrice, procedures } from '@/data/clinic';
import { BookLink } from './Book';
import { SlotMark } from './Logo';

export function Procedures() {
  const directions = [...new Set(procedures.map((p) => p.direction))];
  return (
    <section className="section procs" id="ceny" data-theme="day" aria-labelledby="procs-title">
      <div className="procs__head">
        <h2 id="procs-title" className="section-title">
          Процедуры и цены
        </h2>
        <p className="lead">Цена приёма известна заранее и не меняется на месте. Оплата наличными, картой, Click или Payme.</p>
      </div>
      <div className="procs__groups">
        {directions.map((dir) => (
          <div key={dir} className="procs__group">
            <h3 className="procs__dir">{dir}</h3>
            <table className="procs__table">
              <caption className="visually-hidden">{dir}</caption>
              <thead className="visually-hidden">
                <tr>
                  <th scope="col">Процедура</th>
                  <th scope="col">Врач</th>
                  <th scope="col">Цена</th>
                </tr>
              </thead>
              <tbody>
                {procedures
                  .filter((p) => p.direction === dir)
                  .map((p) => {
                    const doc = doctors.find((d) => d.procedures.includes(p.slug))!;
                    return (
                      <tr key={p.slug} className="procs__row">
                        <th scope="row" className="procs__name">
                          {p.name}
                        </th>
                        <td className="procs__doc">{doc.name}</td>
                        <td className="procs__price num">{formatPrice(p.price)}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </section>
  );
}

const steps = [
  ['Выбираете врача и время', 'В Telegram-боте: врач, процедура, день, свободный час. Звонить не нужно.'],
  ['Получаете напоминание', 'За сутки и за два часа до приёма бот пришлёт адрес и кнопку «Приду».'],
  ['Приходите к своему часу', 'Время закреплено только за вами: следующий пациент записан после окончания вашего приёма.'],
  ['Записываетесь снова в один тап', 'Повторный визит к тому же врачу — из истории записей в боте.'],
];

export function Visit() {
  return (
    <section className="section visit" data-theme="day" aria-labelledby="visit-title">
      <h2 id="visit-title" className="section-title">
        Как проходит визит
      </h2>
      <ol className="visit__steps">
        {steps.map(([t, d], i) => (
          <li key={t} className="visit__step">
            <span className="visit__n num" aria-hidden="true">
              {i + 1}
            </span>
            <h3 className="visit__t">{t}</h3>
            <p className="visit__d">{d}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Contacts() {
  return (
    <footer className="section contacts" id="kontakty" data-theme="evening" aria-labelledby="contacts-title">
      <div id="zapis" />
      <h2 id="contacts-title" className="contacts__title">
        Следующий свободный час может быть вашим
      </h2>
      <BookLink className="slot-btn slot-btn--free contacts__cta">Записаться в Telegram</BookLink>

      <div className="contacts__grid">
        <div>
          <h3 className="contacts__h">Адрес</h3>
          <p>{clinic.address}</p>
          <p className="contacts__muted">{clinic.landmark}</p>
        </div>
        <div>
          <h3 className="contacts__h">Часы работы</h3>
          <dl className="contacts__hours">
            {clinic.hours.map(([d, h]) => (
              <div key={d}>
                <dt>{d}</dt>
                <dd className="num">{h}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div>
          <h3 className="contacts__h">Телефон</h3>
          <p className="num">{clinic.phone}</p>
          <p className="contacts__muted">Запись по телефону — в рабочие часы, в боте — круглосуточно.</p>
        </div>
      </div>

      <div className="contacts__foot">
        <span className="logo">
          <SlotMark />
          <span className="logo__word">Alexander Med</span>
        </span>
        <p className="contacts__muted">Тестовый проект: врачи, цены и контакты вымышленные.</p>
      </div>
    </footer>
  );
}
