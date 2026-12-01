// Направления карточками, как проходит визит, подвал с контактами.
import { clinic, doctors, formatPrice, procedures } from '@/data/clinic';
import { BookLink } from './Book';
import { LogoMark } from './Logo';
import { Icon, directionIcon } from './Icon';

export function Procedures() {
  const directions = [...new Set(procedures.map((p) => p.direction))];
  return (
    <section className="section procs" id="ceny" data-theme="day" aria-labelledby="procs-title">
      <div className="section-head">
        <h2 id="procs-title" className="section-title">
          Направления и цены
        </h2>
        <p className="lead">Цена приёма известна заранее и не меняется на месте. Оплата наличными, картой, Click или Payme.</p>
      </div>
      <ul className="procs__grid">
        {directions.map((dir) => {
          const items = procedures.filter((p) => p.direction === dir);
          const doc = doctors.find((d) => d.procedures.includes(items[0].slug))!;
          return (
            <li key={dir} className="card liquid liquid--solid procs__card">
              <div className="card__top">
                <span className="card__icon">
                  <Icon name={directionIcon[dir] ?? 'heart'} />
                </span>
                <span className="card__meta num">
                  <Icon name="clock" className="icon icon--sm" />
                  {doc.sessionMinutes} мин
                </span>
              </div>
              <h3 className="card__title">{dir}</h3>
              <p className="card__text">
                {doc.name}, {doc.specialty.toLowerCase().startsWith('лор') ? doc.specialty : doc.specialty.toLowerCase()}
              </p>
              <dl className="card__prices">
                {items.map((p) => (
                  <div key={p.slug}>
                    <dt>{p.name}</dt>
                    <dd className="num">{formatPrice(p.price)}</dd>
                  </div>
                ))}
              </dl>
              <BookLink doctor={doc.name} className="card__link" cursor="Записаться">
                Записаться к врачу
                <Icon name="arrow" className="icon icon--sm" />
              </BookLink>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const steps = [
  ['Выбираете врача и время', 'В Telegram-боте: врач, процедура, день, свободный час. Звонить не нужно.', 'calendar'],
  ['Получаете напоминание', 'За сутки и за два часа до приёма бот пришлёт адрес и кнопку «Приду».', 'telegram'],
  ['Приходите к своему часу', 'Время закреплено за вами: следующий пациент записан после окончания вашего приёма.', 'clock'],
  ['Записываетесь снова', 'Повторный визит к тому же врачу — в один тап из истории записей в боте.', 'restore'],
] as const;

export function Visit() {
  return (
    <section className="section visit" data-theme="day" aria-labelledby="visit-title">
      <div className="section-head">
        <h2 id="visit-title" className="section-title">
          Как проходит визит
        </h2>
      </div>
      <ol className="visit__steps">
        {steps.map(([t, d, icon], i) => (
          <li key={t} className="card liquid liquid--solid visit__step">
            <div className="card__top">
              <span className="card__icon">
                <Icon name={icon} />
              </span>
              <span className="visit__n num" aria-hidden="true">
                {i + 1}
              </span>
            </div>
            <h3 className="card__title">{t}</h3>
            <p className="card__text">{d}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Contacts() {
  return (
    <footer className="contacts" id="kontakty" data-theme="evening" aria-labelledby="contacts-title">
      <div id="zapis" />
      <div className="contacts__hero">
        <h2 id="contacts-title" className="contacts__title">
          Следующий свободный час может быть вашим
        </h2>
        <BookLink className="slot-btn slot-btn--free">Записаться в Telegram</BookLink>
      </div>

      <div className="contacts__grid">
        <div className="contacts__col">
          <h3 className="contacts__h">Контакты</h3>
          <p className="contacts__line">
            <Icon name="pin" />
            <span>
              {clinic.address}
              <span className="contacts__muted">{clinic.landmark}</span>
            </span>
          </p>
        </div>
        <div className="contacts__col">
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
        <div className="contacts__col">
          <h3 className="contacts__h">Направления</h3>
          <ul className="contacts__list">
            {[...new Set(procedures.map((p) => p.direction))].map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </div>
        <div className="contacts__col">
          <div className="contacts__social">
            <a href="#zapis" className="contacts__round liquid liquid--dark" aria-label="Telegram (бот подключим на этапе 4)">
              <Icon name="telegram" />
            </a>
            <a href="#kontakty" className="contacts__round liquid liquid--dark" aria-label="Instagram (ссылка появится позже)">
              <Icon name="instagram" />
            </a>
          </div>
          <h3 className="contacts__h">Регистратура</h3>
          <p className="contacts__phone num">{clinic.phone}</p>
        </div>
      </div>

      <div className="contacts__foot">
        <span className="logo">
          <LogoMark />
          <span className="logo__word">Alexander Med</span>
        </span>
        <p className="contacts__muted">Тестовый проект: врачи, цены и контакты вымышленные.</p>
      </div>
    </footer>
  );
}
