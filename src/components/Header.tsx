import { Logo } from './Logo';
import { BookLink } from './Book';

// Шапка из трёх стеклянных «капсул»: логотип, разделы, запись.
export default function Header() {
  return (
    <header className="header">
      <a href="#top" className="header__logo liquid" data-liquid="1" data-liquid-blur="10" aria-label="Alexander Med, наверх">
        <Logo size={28} />
      </a>
      <nav className="header__nav liquid" data-liquid="1" data-liquid-blur="10" aria-label="Разделы">
        <a href="#vremya">Свободное время</a>
        <a href="#vrachi">Врачи</a>
        <a href="#ceny">Цены</a>
        <a href="#kontakty">Контакты</a>
      </nav>
      <BookLink className="slot-btn liquid header__cta">Записаться</BookLink>
    </header>
  );
}
