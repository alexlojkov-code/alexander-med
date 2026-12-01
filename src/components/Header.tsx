import { Logo } from './Logo';
import { BookLink } from './Book';

export default function Header() {
  return (
    <header className="header">
      <a href="#top" className="header__logo" aria-label="Alexander Med, наверх">
        <Logo />
      </a>
      <nav className="header__nav" aria-label="Разделы">
        <a href="#vremya">Свободное время</a>
        <a href="#vrachi">Врачи</a>
        <a href="#ceny">Цены</a>
        <a href="#kontakty">Контакты</a>
      </nav>
      <BookLink className="slot-btn slot-btn--glass header__cta">Записаться</BookLink>
    </header>
  );
}
