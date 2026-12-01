import Header from '@/components/Header';
import Hero from '@/components/Hero';
import DayDial from '@/components/DayDial';
import Doctors from '@/components/Doctors';
import { Contacts, Procedures, Visit } from '@/components/Sections';
import Preloader from '@/components/Preloader';
import SmoothScroll from '@/components/SmoothScroll';
import ThemeDriver from '@/components/ThemeDriver';
import SceneLoader from '@/components/SceneLoader';
import LiquidGlass from '@/components/LiquidGlass';
import { BookToast } from '@/components/Book';
import './landing.css';

export default function Page() {
  return (
    <>
      <a href="#main" className="skip-link">
        К содержимому
      </a>
      <Preloader />
      <SceneLoader />
      <Header />
      <main id="main">
        <Hero />
        <DayDial />
        <Doctors />
        <Procedures />
        <Visit />
      </main>
      <Contacts />
      <BookToast />
      <SmoothScroll />
      <ThemeDriver />
      <LiquidGlass />
    </>
  );
}
