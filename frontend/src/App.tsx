import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import { HashRouter, Routes, Route, useNavigate, useLocation, useParams, Link } from 'react-router-dom';
import { ArrowDown, ArrowRight, ArrowUpRight, Camera, Check, ChevronLeft, MapPin, MessageSquareQuote, Minus, Moon, Navigation, Phone, Plus, Search, ShoppingBag, Sparkles, Sun, UserRound, X } from 'lucide-react';
import { categories, dishes, formatPrice, getCategory, getCategoryDishes, getDish, type Dish } from './data/menu';
import './index.css';
import { BackendProvider, useAuth } from './supabase/BackendProvider';
import { supabase, errorMessage } from './supabase/client';
import { placeOrder, reserveTable } from './supabase/api';
import { useCart } from './supabase/useCart';
import { Account } from './supabase/Account';
import { Admin } from './supabase/Admin';

const PHONE = '918681992233';
const DISPLAY_PHONE = '+91 86819 92233';
const ADDRESS = '14 Gokhale Road, Chinna Chokikulam, Madurai, Tamil Nadu 625002';
const MAP_URL = 'https://maps.app.goo.gl/suUbeErgfE7oX3bFA';
const INSTAGRAM = 'https://www.instagram.com/raaharestaurant/';
const MENU_PDF = 'https://drive.google.com/file/d/1JFxK_IsOIEGYLg50jsw3XK3eDTmx0mPE/view';


function useOpenStatus() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const update = () => {
      const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
      const hour = Number(parts.find((part) => part.type === 'hour')?.value || 0);
      const minute = Number(parts.find((part) => part.type === 'minute')?.value || 0);
      const now = hour * 60 + minute;
      setOpen(now >= 11 * 60 + 30 && now < 23 * 60 + 30);
    };
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return open;
}

function Brand({ onClick, tabIndex }: { onClick?: () => void; tabIndex?: number }) {
  return <button className="brand" tabIndex={tabIndex} onClick={onClick} aria-label="Raaha Restaurant and Grill, home"><img src="/images/raaha-mark.png" alt="" /><span className="brand-words"><strong>RAAHA</strong><small>RESTAURANT &amp; GRILL</small></span></button>;
}

function DietaryMark({ type }: { type: Dish['dietary'] }) {
  return <span className={`diet-mark ${type}`} aria-label={type === 'veg' ? 'Vegetarian' : 'Non-vegetarian'}><span /></span>;
}

const HERO_ORBIT_IDS = ['legendary-bbq', 'chicken-mandi', 'butter-chicken-masala', 'chicken-dum-biryani', 'pistachio-kunafa'];
const FILM_SECONDS = 21.5;
// Remember completion only for this page load, not across refreshes.
// Returning from a menu route keeps the normal home, but reload restores the intro.
let introCompleted = false;
const hasSeenIntro = () => introCompleted;

function HeroVideo({ videoRef }: { videoRef: RefObject<HTMLVideoElement | null> }) {
  return (
    <video
      ref={videoRef}
      className="hero-film"
      src="/videos/raaha-scroll.mp4"
      poster="/images/raaha-full-no-title.jpg"
      muted
      playsInline
      preload="auto"
      aria-hidden="true"
    />
  );
}

function HomePage({
  onCategory,
  onDish,
  onSection,
  onSearch,
  filmFinished,
  onFilmFinishedChange,
}: {
  onCategory: (id: string) => void;
  onDish: (id: string) => void;
  onSection: (id: string) => void;
  onSearch: () => void;
  filmFinished: boolean;
  onFilmFinishedChange: (finished: boolean) => void;
}) {
  const isOpen = useOpenStatus();
  const [mapView, setMapView] = useState<'map' | 'details'>('map');
  const [orbitOrder, setOrbitOrder] = useState<string[]>(HERO_ORBIT_IDS);
  const [menuFilter, setMenuFilter] = useState<string>('all');
  const heroRef = useRef<HTMLElement>(null);
  const holdRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const filmFinishedRef = useRef(filmFinished);
  const [introPlayed, setIntroPlayed] = useState(hasSeenIntro);
  const completionPending = useRef(false);
  const scrollAfterIntro = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (!introPlayed) return;
    onFilmFinishedChange(true);
    if (scrollAfterIntro.current !== null) {
      window.scrollTo({ top: scrollAfterIntro.current, behavior: 'instant' });
      scrollAfterIntro.current = null;
    }
  }, [introPlayed, onFilmFinishedChange]);
  const filteredCategory = menuFilter === 'all' ? undefined : getCategory(menuFilter);
  const filteredDishes = filteredCategory ? getCategoryDishes(filteredCategory.id) : [];

  // Scroll range that drives the film: it starts at the top of the hero and ends where the dish showcase begins.
  const filmRange = useCallback(() => {
    const hero = heroRef.current;
    if (!hero) return { start: 0, end: 0 };
    const start = hero.getBoundingClientRect().top + window.scrollY;
    return { start, end: start + (holdRef.current?.offsetHeight ?? 0) };
  }, []);

  // Scrub the film with the scroll position, forwards and backwards, and reveal the dish showcase once it has played through.
  useEffect(() => {
    if (introPlayed) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let range = filmRange();
    let frame = 0;
    let lastFrame = 0;
    let targetTime = 0;
    let displayedTime = 0;
    let disposed = false;
    let endRequested = false;

    const finishIntro = () => {
      if (completionPending.current || disposed) return;
      completionPending.current = true;
      introCompleted = true;
      scrollAfterIntro.current = Math.max(0, window.scrollY - (range.end - range.start));
      filmFinishedRef.current = true;
      onFilmFinishedChange(true);
      setIntroPlayed(true);
    };

    // Coalesce scroll events into animation frames. Never interrupt a decoder
    // seek: it must finish before we send the latest eased position.
    const animate = (now: number) => {
      frame = 0;
      const video = videoRef.current;
      if (!video || disposed) return;
      const dt = lastFrame ? Math.min(now - lastFrame, 50) : 16;
      lastFrame = now;
      const delta = targetTime - displayedTime;
      displayedTime = Math.abs(delta) < 0.016 || reducedMotion.matches
        ? targetTime
        : displayedTime + delta * (1 - Math.exp(-dt / 170));
      if (Number.isFinite(video.duration) && video.duration > 0 && !video.seeking) {
        const time = Math.min(displayedTime, video.duration - 0.05);
        if (Math.abs(video.currentTime - time) > 0.016) video.currentTime = time;
      }
      // Wait for the decoder to present the ending instead of removing the
      // video the instant the user reaches the end of the scroll track.
      if (endRequested && !video.seeking && video.readyState >= 2 &&
          video.currentTime >= FILM_SECONDS - 0.08) {
        finishIntro();
        return;
      }
      if (Math.abs(targetTime - displayedTime) > 0.016 ||
          (video.readyState >= 1 && Math.abs(video.currentTime - targetTime) > 0.05)) {
        frame = requestAnimationFrame(animate);
      } else {
        lastFrame = 0;
      }
    };
    const schedule = () => {
      if (!frame && !disposed) frame = requestAnimationFrame(animate);
    };
    const syncFilm = () => {
      const { start, end } = range;
      const progress = reducedMotion.matches || end <= start ? 1 : Math.min(1, Math.max(0, (window.scrollY - start) / (end - start)));
      targetTime = progress * FILM_SECONDS;
      schedule();
      endRequested = progress >= 0.995;
      if (endRequested) targetTime = FILM_SECONDS;
      if (reducedMotion.matches) finishIntro();
    };
    // Read layout only when its size changes, not on every scroll/seek event.
    const measure = () => { range = filmRange(); syncFilm(); };
    const observer = new ResizeObserver(measure);
    if (heroRef.current) observer.observe(heroRef.current);
    if (holdRef.current) observer.observe(holdRef.current);
    const video = videoRef.current;
    // Some mobile browsers only fetch the film once playback has started, so prime it on the first touch if it has not loaded yet.
    const primeFilm = () => {
      if (!video || video.readyState >= 1) return;
      video.play().then(() => { video.pause(); syncFilm(); }).catch(() => {});
    };
    syncFilm();
    window.addEventListener('scroll', syncFilm, { passive: true });
    window.addEventListener('resize', measure);
    window.addEventListener('pointerdown', primeFilm, { passive: true });
    window.addEventListener('touchend', primeFilm, { passive: true });
    reducedMotion.addEventListener('change', measure);
    video?.addEventListener('loadedmetadata', syncFilm);
    video?.addEventListener('seeked', schedule);
    video?.addEventListener('loadeddata', schedule);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('scroll', syncFilm);
      window.removeEventListener('resize', measure);
      window.removeEventListener('pointerdown', primeFilm);
      window.removeEventListener('touchend', primeFilm);
      reducedMotion.removeEventListener('change', measure);
      video?.removeEventListener('loadedmetadata', syncFilm);
      video?.removeEventListener('seeked', schedule);
      video?.removeEventListener('loadeddata', schedule);
    };
  }, [filmRange, introPlayed, onFilmFinishedChange]);

  const orbitDishes = orbitOrder.map((id) => getDish(id)).filter((item): item is Dish => Boolean(item));
  const centerDish = orbitDishes[0] || dishes[0];
  const centerCategory = getCategory(centerDish.categoryId);
  const satelliteDishes = orbitDishes.slice(1, 5);

  const swapOrbitDish = (satelliteIndex: number) => {
    setOrbitOrder((previous) => {
      const next = [...previous];
      const targetIndex = satelliteIndex + 1;
      [next[0], next[targetIndex]] = [next[targetIndex], next[0]];
      return next;
    });
  };

  const [reservationBusy, setReservationBusy] = useState(false);
  const [reservationMessage, setReservationMessage] = useState('');
  const reservationId = useRef(crypto.randomUUID());
  const requestTable = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (reservationBusy) return;
    const element = event.currentTarget;
    setReservationBusy(true); setReservationMessage('');
    form.set('request_id', reservationId.current);
    try {
      const id = await reserveTable(form);
      setReservationMessage(`Table request #${id.slice(0,8)} saved. Await restaurant confirmation in your account.`);
      reservationId.current = crypto.randomUUID(); element.reset();
    } catch (error) { setReservationMessage(errorMessage(error)); }
    finally { setReservationBusy(false); }
  };

  return <main>
    <section ref={heroRef} className={`hero ${filmFinished ? 'is-showcase' : ''} ${introPlayed ? 'intro-complete' : ''}`} id="home">
      <div className="hero-pin">
        <div className="hero-video-layer" aria-hidden={filmFinished}>
          <div className="hero-poster" />
          {!introPlayed && <HeroVideo videoRef={videoRef} />}
          <div className="hero-tint" />
        </div>
        <div className="hero-showcase-backdrop" aria-hidden="true" />
      </div>

      <div className="hero-content shell" inert={!filmFinished} aria-hidden={!filmFinished}>
        <div className="hero-grid">
          <div className="hero-copy">
            <div className="hero-status-pill hero-rise">
              <span className={`hero-pill-dot ${isOpen ? 'is-open' : ''}`} />
              <span>MADURAI</span>
              <span className="hero-pill-sep">|</span>
              <span>{isOpen ? 'OPEN NOW · 11:30 AM – 11:30 PM' : '11:30 AM – 11:30 PM DAILY'}</span>
            </div>

            <h1 className="hero-headline hero-rise">
              Come <em>hungry,</em><br />
              <b>leave</b> happy.
            </h1>

            <p className="hero-sub hero-rise">
              Arabian mandi, charcoal grills, Indian classics, and warm desserts on Gokhale Road, Chinna Chokikulam.
            </p>

            <div className="hero-actions hero-rise">
              <button className="btn hero-btn-primary" onClick={() => onSection('menu')}>
                Explore our menu <ArrowRight size={17} />
              </button>
              <button className="btn hero-btn-secondary" onClick={() => onSection('contact')}>
                Book a table
              </button>

            </div>

            <div className="hero-facts hero-rise">
              <div>
                <strong>{categories.length}</strong>
                <span>MENU CATEGORIES</span>
              </div>
              <div>
                <strong>{dishes.length}</strong>
                <span>FEATURED DISHES</span>
              </div>
              <div>
                <strong>11:30–11:30</strong>
                <span>DAILY HOURS</span>
              </div>
            </div>

            <p className={`hero-tap-cue ${filmFinished ? 'is-revealed' : ''}`}>
              <span /> TAP ANY DISH ON THE ORBIT TO SWAP IT TO THE CENTRE →
            </p>
          </div>

          <div className={`hero-orbit ${filmFinished ? 'is-revealed' : ''}`} aria-label="Featured Raaha dishes">
            <div className="orbit-glow" aria-hidden="true" />
            <div className="orbit-ring orbit-ring-outer" aria-hidden="true" />
            <div className="orbit-ring orbit-ring-inner" aria-hidden="true" />

            <span className="orbit-badge">
              <Sparkles size={11} />
              {centerDish.id === 'legendary-bbq' || centerDish.id === 'bbq-fish-boneless' ? 'MUST TRY' : centerCategory?.name.toUpperCase()}
            </span>

            <button
              className="orbit-center"
              onClick={() => onDish(centerDish.id)}
              aria-label={`${centerDish.name}, ${formatPrice(centerDish.price)}, view dish details`}
            >
              <img src={centerDish.image} alt={`Illustrative photograph for ${centerDish.name}`} />
              <span className="orbit-center-scrim" aria-hidden="true" />
              <span className="orbit-center-copy">
                <small>{centerCategory?.name.toUpperCase()}</small>
                <strong>{centerDish.name}</strong>
                <span>
                  <i className={`orbit-diet ${centerDish.dietary}`} aria-hidden="true" />
                  {formatPrice(centerDish.price)} · Order now →
                </span>
              </span>
            </button>

            {satelliteDishes.map((dish, index) => (
              <button
                key={dish.id}
                className={`orbit-sat orbit-sat-${index + 1}`}
                onClick={() => swapOrbitDish(index)}
                aria-label={`Swap ${dish.name} (${formatPrice(dish.price)}) to centre`}
              >
                <span className="orbit-sat-inner">
                  <img src={dish.image} alt={`Illustrative photograph for ${dish.name}`} />
                  <span className="orbit-sat-price">{formatPrice(dish.price)}</span>
                </span>
              </button>
            ))}

            <div className="orbit-from-seal" aria-label="Menu dishes starting from ₹74">
              <small>FROM</small>
              <strong>₹74</strong>
            </div>

            <div className="orbit-stamp" aria-hidden="true">
              <svg viewBox="0 0 100 100" className="orbit-stamp-ring">
                <defs>
                  <path id="raaha-stamp-circle" d="M 50,50 m -36,0 a 36,36 0 1,1 72,0 a 36,36 0 1,1 -72,0" />
                </defs>
                <text>
                  <textPath href="#raaha-stamp-circle">RAAHA MADURAI • FRESHLY GRILLED • </textPath>
                </text>
              </svg>
              <span className="orbit-stamp-core" />
            </div>

            <p className={`hero-orbit-cue ${filmFinished ? 'is-revealed' : ''}`}>
              <span /> TAP A DISH TO SWAP IT TO THE CENTRE →
            </p>
          </div>
        </div>
        <button className="hero-scroll m3-fab" onClick={() => onSection('menu')} aria-label="Scroll to explore the menu"><ArrowDown size={19} /></button>
      </div>
      <div className="hero-track" aria-hidden="true" ref={holdRef} />
    </section>

    <section className="menu-section section-space" id="menu">
      <div className="shell">
        <div className="section-top">
          <div>
            <span className="eyebrow">01 / EXPLORE THE MENU</span>
            <h2>What sounds <em>good?</em></h2>
          </div>
          <div className="menu-top-right">
            <p>Browse food categories or pick a collection below in frosted glassmorphism to explore dishes.</p>
            <button className="menu-search-pill m3-tonal-btn" onClick={onSearch}><Search size={15} /> Search dishes</button>
          </div>
        </div>

        <div className="glass-category-bar" role="tablist" aria-label="Menu food categories">
          <button
            role="tab"
            aria-selected={menuFilter === 'all'}
            className={`glass-cat-pill m3-filter-chip ${menuFilter === 'all' ? 'is-active' : ''}`}
            onClick={() => setMenuFilter('all')}
          >
            {menuFilter === 'all' && <Check size={14} strokeWidth={2.5} aria-hidden="true" />}
            <span>All Categories</span>
            <small>{categories.length}</small>
          </button>
          {categories.map((category) => (
            <button
              key={category.id}
              role="tab"
              aria-selected={menuFilter === category.id}
              className={`glass-cat-pill m3-filter-chip ${menuFilter === category.id ? 'is-active' : ''}`}
              onClick={() => setMenuFilter(category.id)}
            >
              {menuFilter === category.id && <Check size={14} strokeWidth={2.5} aria-hidden="true" />}
              <span>{category.name}</span>
              <small>{getCategoryDishes(category.id).length}</small>
            </button>
          ))}
        </div>

        {menuFilter === 'all' ? (
          <div className="category-grid">
            {categories.map((category, index) => (
              <button
                className="category-tile glass-card"
                key={category.id}
                onClick={() => onCategory(category.id)}
                aria-label={`Explore ${category.name}`}
              >
                <img src={category.image} alt={`Illustrative dish for ${category.name}`} loading="lazy" />
                <span className="category-shade" aria-hidden="true" />
                <span className="glass-card-top">
                  <span className="glass-pill-tag">0{index + 1}</span>
                  <span className="glass-pill-tag">{getCategoryDishes(category.id).length} DISHES</span>
                </span>
                <span className="glass-tile-panel">
                  <span className="glass-tile-text">
                    <strong>{category.name}</strong>
                    <small>{category.note}</small>
                  </span>
                  <span className="round-arrow glass-arrow"><ArrowUpRight size={19} /></span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          filteredCategory && (
            <div className="menu-dishes-view">
              <div className="glass-category-banner">
                <div>
                  <span className="eyebrow">CATEGORY / 0{categories.indexOf(filteredCategory) + 1}</span>
                  <h3>{filteredCategory.name}<em>.</em></h3>
                  <p>{filteredCategory.note} · {filteredDishes.length} dishes from the printed menu.</p>
                </div>
                <div className="glass-banner-actions">
                  <Link className="btn btn-dark" to={`/menu/${filteredCategory.id}`}>
                    View full menu page <ArrowUpRight size={17} />
                  </Link>
                  <button className="btn btn-outline" onClick={() => setMenuFilter('all')}>
                    All categories
                  </button>
                </div>
              </div>

              <div className="glass-dish-grid">
                {filteredDishes.map((dish, index) => (
                  <button
                    key={dish.id}
                    className="glass-dish-card"
                    onClick={() => onDish(dish.id)}
                    aria-label={`${dish.name}, ${formatPrice(dish.price)}, view dish`}
                  >
                    <img src={dish.image} alt={`Illustrative photograph for ${dish.name}`} loading="lazy" />
                    <span className="glass-dish-shade" aria-hidden="true" />
                    <span className="glass-card-top">
                      <span className="glass-pill-tag">
                        <i className={`glass-diet-dot ${dish.dietary}`} aria-hidden="true" />
                        {filteredCategory.name}
                      </span>
                      <span className="glass-pill-tag">0{index + 1}</span>
                    </span>
                    <span className="glass-tile-panel">
                      <span className="glass-tile-text">
                        <strong>{dish.name}</strong>
                        <small>{formatPrice(dish.price)}{dish.portion ? ` · ${dish.portion}` : ''}</small>
                      </span>
                      <span className="round-arrow glass-arrow"><ArrowUpRight size={18} /></span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )
        )}

        <div className="menu-footnote">
          <span>Food photography is illustrative. Dishes and prices should be confirmed with the restaurant.</span>
          <a href={MENU_PDF} target="_blank" rel="noreferrer">View original menu PDF <ArrowUpRight size={17} /></a>
        </div>
      </div>
    </section>

    <section className="intro-section section-space" id="about">
      <div className="shell intro-layout">
        <div className="intro-copy"><span className="eyebrow">02 / THE RAAHA TABLE</span><h2>For the love of<br /><em>coming together.</em></h2><p>From Arabian rice and live-grill favourites to Indian classics and something sweet, there is room for every craving at Raaha.</p><p>Find us on Gokhale Road in Chinna Chokikulam, Madurai.</p><button className="under-link" onClick={() => onSection('service')}>More about Raaha <ArrowUpRight size={19} /></button></div>
        <div className="intro-photo m3-card-media"><img src="/images/gallery-interior.jpg" alt="A look inside Raaha Restaurant and Grill in Madurai" loading="lazy" /><span className="photo-caption">A PLACE TO STAY A LITTLE LONGER</span></div>
      </div>
    </section>

    <section className="service-section section-space" id="service">
      <div className="shell service-layout">
        <div>
          <span className="eyebrow light">03 / THE EXPERIENCE</span>
          <h2>More than<br /><em>just a meal.</em></h2>
          <p>Good food has a way of bringing people closer.</p>
        </div>
        <div className="service-list">
          <div className="m3-service-card"><span>01</span><h3>Dine in</h3><p>Pull up a chair and settle in.</p></div>
          <div className="m3-service-card"><span>02</span><h3>Home delivery</h3><p>Reach out to ask about delivery in your area.</p></div>
          <div className="m3-service-card"><span>03</span><h3>Gather &amp; celebrate</h3><p>Banquet hall with 60-seat capacity and outdoor catering enquiries.</p></div>
        </div>
      </div>
    </section>

    <section className="gallery-section section-space" id="gallery">
      <div className="shell">
        <div className="section-top">
          <div><span className="eyebrow">04 / A LOOK INSIDE</span><h2>Scenes from <em>Raaha.</em></h2></div>
          <p>Real glimpses from the restaurant in Madurai.</p>
        </div>
        <div className="gallery-grid">
          <div className="gallery-card"><img src="/images/gallery-interior.jpg" alt="Raaha dining space being prepared" loading="lazy" /></div>
          <div className="gallery-card"><img src="/images/gallery-table.jpg" alt="Seating and tables at Raaha" loading="lazy" /></div>
          <div className="gallery-card"><img src="/images/gallery-gathering.jpg" alt="Guests dining at Raaha Restaurant and Grill" loading="lazy" /></div>
        </div>
      </div>
    </section>

    <section className="reviews-section">
      <div className="shell">
        <div className="reviews-inner m3-elevated-card">
          <span className="m3-tonal-icon" aria-hidden="true"><MessageSquareQuote size={22} /></span>
          <span className="eyebrow">05 / GUEST STORIES</span>
          <h2>Good words,<br /><em>coming soon.</em></h2>
          <p>We have not added guest quotes yet. Your next visit could be part of the story.</p>
          <a className="btn btn-outline" href={INSTAGRAM} target="_blank" rel="noreferrer">Follow along on Instagram <ArrowUpRight size={17} /></a>
        </div>
      </div>
    </section>

    <section className="contact-section section-space" id="contact">
      <div className="shell">
        <div className="section-top contact-heading">
          <div><span className="eyebrow">06 / FIND YOUR WAY</span><h2>See you at <em>Raaha.</em></h2></div>
          <p>Come by, call ahead, or send a table request. We would love to welcome you.</p>
        </div>
        <div className="visit-grid">
          <div className="visit-info m3-surface-card">
            <div className={`open-status ${isOpen ? 'is-open' : ''}`}><span className="status-dot" />{isOpen ? 'Open now' : 'Closed now'} <span>11:30 AM - 11:30 PM daily</span></div>
            <div className="visit-block"><span>VISIT US</span><p>{ADDRESS}</p><a href={MAP_URL} target="_blank" rel="noreferrer">Get directions <ArrowUpRight size={17} /></a></div>
            <div className="visit-block"><span>GIVE US A CALL</span><p><a href={`tel:+${PHONE}`}>{DISPLAY_PHONE}</a></p><small>Also: 0452 4900011</small></div>
            <div className="visit-block"><span>EMAIL</span><p><a href="mailto:sultham456@gmail.com">sultham456@gmail.com</a></p></div>
            <div className="visit-actions">
              <a className="btn btn-dark" href={`tel:+${PHONE}`}><Phone size={17} /> Call Raaha</a>
              <a className="btn btn-outline" href={`https://wa.me/${PHONE}`} target="_blank" rel="noreferrer">WhatsApp <ArrowUpRight size={17} /></a>
            </div>
            <small className="hours-note">Hours are based on the restaurant's public listing. Please call to confirm.</small>
          </div>
          <div className="map-panel">
            <div className="map-tabs">
              <span><MapPin size={17} /> MADURAI, TAMIL NADU</span>
              <div className="m3-segmented" role="group" aria-label="Map view mode">
                <button type="button" className={mapView === 'map' ? 'selected' : ''} onClick={() => setMapView('map')}>
                  {mapView === 'map' && <Check size={14} strokeWidth={2.5} />}
                  Map
                </button>
                <button type="button" className={mapView === 'details' ? 'selected' : ''} onClick={() => setMapView('details')}>
                  {mapView === 'details' && <Check size={14} strokeWidth={2.5} />}
                  Visit details
                </button>
              </div>
            </div>
            {mapView === 'map' ? (
              <iframe title="Map showing Raaha Restaurant and Grill in Madurai" src="https://www.google.com/maps?q=Raaha%20Restaurant%20%26%20Grill%2C%2014%20Gokhale%20Road%2C%20Madurai&z=17&output=embed" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
            ) : (
              <div className="map-details">
                <Navigation size={36} strokeWidth={1.3} />
                <h3>Come find us.</h3>
                <p>14 Gokhale Road, Chinna Chokikulam<br />Opp. Booma Nursing Home<br />Madurai, Tamil Nadu 625002</p>
                <a className="btn btn-dark" href={MAP_URL} target="_blank" rel="noreferrer">Open directions <ArrowUpRight size={17} /></a>
              </div>
            )}
          </div>
        </div>
        <div className="reservation-layout m3-surface-card-lg">
          <div>
            <span className="eyebrow">SAVE YOUR SEAT</span>
            <h2>Make a little<br /><em>time for us.</em></h2>
            <p>Sign in using Account, then send a table request. Check your account for confirmation from the restaurant.</p>
          </div>
          <form className="reservation-form" onSubmit={requestTable}>
            <div className="form-pair">
              <label className="m3-field"><span>Your name</span><input name="name" type="text" placeholder="Full name" required /></label>
              <label className="m3-field"><span>Phone number</span><input name="phone" type="tel" placeholder="Your mobile number" required /></label>
            </div>
            <div className="form-pair">
              <label className="m3-field"><span>Party size</span><select name="guests" defaultValue="2"><option value="1">1 guest</option><option value="2">2 guests</option><option value="3">3 guests</option><option value="4">4 guests</option><option value="5">5 guests</option><option value="6">6 guests</option><option value="7+">7+ guests</option></select></label>
              <label className="m3-field"><span>Date</span><input name="date" type="date" min={new Date().toISOString().split('T')[0]} required /></label>
            </div>
            <div className="form-pair">
              <label className="m3-field"><span>Time</span><input name="time" type="time" min="11:30" max="23:30" required /></label>
              <label className="m3-field"><span>Message (optional)</span><input name="message" type="text" placeholder="Anything we should know?" /></label>
            </div>
            <button className="btn btn-dark" type="submit" disabled={reservationBusy || !supabase}>{reservationBusy ? 'Saving…' : 'Request a table'} <ArrowUpRight size={18} /></button>{reservationMessage && <p role="status">{reservationMessage}</p>}
          </form>
        </div>
      </div>
    </section>
  </main>;
}

function CategoryPage({ onDish }: { onDish: (id: string) => void }) {
  const { categoryId = '' } = useParams();
  const [dietFilter, setDietFilter] = useState<'all' | 'veg' | 'nonveg'>('all');
  useEffect(() => setDietFilter('all'), [categoryId]);
  const category = getCategory(categoryId);
  const items = getCategoryDishes(categoryId);
  if (!category) return <NotFound />;
  const visibleItems = dietFilter === 'all' ? items : items.filter((item) => item.dietary === dietFilter);
  const vegCount = items.filter((item) => item.dietary === 'veg').length;
  const nonvegCount = items.filter((item) => item.dietary === 'nonveg').length;

  return (
    <main className="inner-main">
      <div className="shell">
        <div className="breadcrumb">
          <Link to="/">Home</Link>
          <span>/</span>
          <Link to="/" state={{ section: 'menu' }}>Menu</Link>
          <span>/</span>
          <strong>{category.name}</strong>
        </div>

        <div className="inner-heading">
          <span className="eyebrow">THE RAAHA MENU / 0{categories.indexOf(category) + 1}</span>
          <h1>{category.name}<em>.</em></h1>
          <p>{category.note} · {items.length} dishes from the printed menu. Select a dish card to view its details and order.</p>
        </div>

        <div className="glass-category-bar" aria-label="Switch food category">
          <Link to="/" state={{ section: 'menu' }} className="glass-cat-pill m3-filter-chip">
            <span>All Categories</span>
            <small>{categories.length}</small>
          </Link>
          {categories.map((item) => (
            <Link
              key={item.id}
              to={`/menu/${item.id}`}
              className={`glass-cat-pill m3-filter-chip ${item.id === category.id ? 'is-active' : ''}`}
            >
              {item.id === category.id && <Check size={14} strokeWidth={2.5} aria-hidden="true" />}
              <span>{item.name}</span>
              <small>{getCategoryDishes(item.id).length}</small>
            </Link>
          ))}
        </div>

        {vegCount > 0 && nonvegCount > 0 && (
          <div className="diet-chip-row" role="group" aria-label="Filter dishes by dietary option">
            <button className={`m3-filter-chip ${dietFilter === 'all' ? 'is-active' : ''}`} onClick={() => setDietFilter('all')}>
              {dietFilter === 'all' && <Check size={14} strokeWidth={2.5} />}
              <span>All dishes ({items.length})</span>
            </button>
            <button className={`m3-filter-chip ${dietFilter === 'veg' ? 'is-active' : ''}`} onClick={() => setDietFilter('veg')}>
              {dietFilter === 'veg' ? <Check size={14} strokeWidth={2.5} /> : <i className="glass-diet-dot veg" aria-hidden="true" />}
              <span>Veg ({vegCount})</span>
            </button>
            <button className={`m3-filter-chip ${dietFilter === 'nonveg' ? 'is-active' : ''}`} onClick={() => setDietFilter('nonveg')}>
              {dietFilter === 'nonveg' ? <Check size={14} strokeWidth={2.5} /> : <i className="glass-diet-dot nonveg" aria-hidden="true" />}
              <span>Non-Veg ({nonvegCount})</span>
            </button>
          </div>
        )}

        <div className="category-page-grid">
          {visibleItems.map((dish, index) => (
            <button
              key={dish.id}
              className="glass-dish-card"
              onClick={() => onDish(dish.id)}
              aria-label={`View ${dish.name}, ${formatPrice(dish.price)}`}
            >
              <img src={dish.image} alt={`Illustrative photograph for ${dish.name}`} loading="lazy" />
              <span className="glass-dish-shade" aria-hidden="true" />
              <span className="glass-card-top">
                <span className="glass-pill-tag">
                  <i className={`glass-diet-dot ${dish.dietary}`} aria-hidden="true" />
                  {category.name}
                </span>
                <span className="glass-pill-tag">0{index + 1}</span>
              </span>
              <span className="glass-tile-panel">
                <span className="glass-tile-text">
                  <strong>{dish.name}</strong>
                  <small>{formatPrice(dish.price)}{dish.portion ? ` · ${dish.portion}` : ''}</small>
                </span>
                <span className="round-arrow glass-arrow"><ArrowUpRight size={18} /></span>
              </span>
            </button>
          ))}
        </div>

        <p className="image-disclaimer">Illustrative food photography. The actual dish may look different. Prices are from the supplied May 2026 menu and may change.</p>
        <Link className="under-link back-menu" to="/" state={{ section: 'menu' }}><ChevronLeft size={18} /> All categories</Link>
      </div>
    </main>
  );
}

function OrderPage({ onAdd }: { onAdd: (id: string, qty: number) => void }) {
  const { dishId = '' } = useParams();
  const dish = getDish(dishId);
  const [quantity, setQuantity] = useState(1);
  useEffect(() => setQuantity(1), [dishId]);
  if (!dish) return <NotFound />;
  const category = getCategory(dish.categoryId);
  const related = getCategoryDishes(dish.categoryId).filter((item) => item.id !== dish.id).slice(0, 3);
  const orderNow = () => onAdd(dish.id, quantity);
  return (
    <main className="inner-main order-main">
      <div className="shell">
        <div className="breadcrumb">
          <Link to="/">Home</Link>
          <span>/</span>
          <Link to={`/menu/${dish.categoryId}`}>{category?.name}</Link>
          <span>/</span>
          <strong>{dish.name}</strong>
        </div>

        <div className="order-layout">
          <div className="order-image">
            <img src={dish.image} alt={`Illustrative photograph for ${dish.name}`} />
            <span className="order-image-glass">
              <span className="glass-pill-tag">
                <i className={`glass-diet-dot ${dish.dietary}`} aria-hidden="true" />
                {category?.name}
              </span>
              <span className="glass-pill-tag">{formatPrice(dish.price)}</span>
            </span>
          </div>

          <div className="order-content">
            <span className="eyebrow">{category?.name.toUpperCase()} / RAAHA MENU</span>
            <div className="order-title-row">
              <h1>{dish.name}<em>.</em></h1>
              <DietaryMark type={dish.dietary} />
            </div>
            <p className="order-price">{formatPrice(dish.price)} <span>{dish.portion ? `/ ${dish.portion}` : '/ listed serving'}</span></p>
            <div className="order-assist-chips">
              <span className="m3-assist-chip">
                <i className={`glass-diet-dot ${dish.dietary}`} aria-hidden="true" />
                {dish.dietary === 'veg' ? 'Vegetarian' : 'Non-vegetarian'}
              </span>
              {dish.portion && <span className="m3-assist-chip">Portion: {dish.portion}</span>}
              <span className="m3-assist-chip">Menu p.{dish.menuPage}</span>
            </div>
            <div className="m3-detail-cards">
              <div className="order-detail m3-detail-card"><h2>Description</h2><p>The printed menu does not include a description for this dish. Please ask the Raaha team about its preparation.</p></div>
              <div className="order-detail m3-detail-card"><h2>Ingredients &amp; quality</h2><p>Ingredient and allergen information is not listed in the supplied menu. Please confirm ingredients, dietary needs, and quality details with the restaurant before ordering.</p></div>
              <div className="order-detail m3-detail-card">
                <h2>Serving &amp; quantity</h2>
                <p>{dish.portion ? `Menu portion: ${dish.portion}.` : 'Serving details are available from the restaurant.'}</p>
                <div className="qty-stepper">
                  <button aria-label="Decrease quantity" onClick={() => setQuantity((value) => Math.max(1, value - 1))}><Minus size={17} /></button>
                  <span>{quantity}</span>
                  <button aria-label="Increase quantity" onClick={() => setQuantity((value) => Math.min(20, value + 1))}><Plus size={17} /></button>
                </div>
              </div>
            </div>
            <div className="order-actions">
              <button className="btn btn-dark" onClick={orderNow}>Add to cart for checkout <ArrowUpRight size={18} /></button>
              <button className="btn btn-outline" onClick={() => onAdd(dish.id, quantity)}>Add to cart <ShoppingBag size={18} /></button>
            </div>
            <p className="order-note">Pay securely through Razorpay from your cart. Payment is verified by Supabase; restaurant acceptance is separate. Image is illustrative.</p>
          </div>
        </div>

        <section className="related-section">
          <span className="eyebrow">KEEP EXPLORING</span>
          <h2>More from <em>{category?.name}.</em></h2>
          <div className="related-grid">
            {related.map((item) => (
              <Link to={`/order/${item.id}`} className="related-item" key={item.id}>
                <img src={item.image} alt={`Illustrative photograph for ${item.name}`} loading="lazy" />
                <span><strong>{item.name}</strong><small>{category?.name} · {formatPrice(item.price)}</small></span>
                <ArrowUpRight size={19} />
              </Link>
            ))}
          </div>
        </section>

        <div className="order-contact">
          <div><span className="eyebrow">QUESTIONS BEFORE YOU ORDER?</span><h2>We're here to help.</h2><p>{ADDRESS}</p></div>
          <div><a href={`tel:+${PHONE}`} className="btn btn-dark"><Phone size={18} /> {DISPLAY_PHONE}</a><a href={MAP_URL} target="_blank" rel="noreferrer" className="under-link">Get directions <ArrowUpRight size={18} /></a></div>
        </div>
      </div>
    </main>
  );
}

function NotFound() { return <main className="not-found"><span className="eyebrow">NOT FOUND</span><h1>That page isn't on the menu.</h1><Link to="/" className="btn btn-dark">Back to Raaha <ArrowRight size={18} /></Link></main>; }

function Modal({ children, onClose, label, className = '' }: { children: ReactNode; onClose: () => void; label: string; className?: string }) {
  return <div className="modal-backdrop" onMouseDown={onClose}><div className={`dialog ${className}`} role="dialog" aria-modal="true" aria-label={label} onMouseDown={(event) => event.stopPropagation()}><button className="dialog-close" onClick={onClose} aria-label={`Close ${label}`}><X size={21} /></button>{children}</div></div>;
}

function Site() {
  const navigate = useNavigate();
  const location = useLocation();
  const [isDark, setIsDark] = useState(() => localStorage.getItem('raaha-theme') === 'dark');
  const [scrolled, setScrolled] = useState(false);
  const [filmFinished, setFilmFinished] = useState(hasSeenIntro);
  const [activeSection, setActiveSection] = useState('home');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedDish, setSelectedDish] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [accountOpen, setAccountOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const { user, recovery } = useAuth();
  useEffect(()=>{if(recovery)setAccountOpen(true);},[recovery]);
  const [snackbar, setSnackbar] = useState<{ message: string; actionLabel?: string } | null>(null);
  const { cart, setCart, cartReady, cartError } = useCart();
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const checkoutId = useRef(crypto.randomUUID());
  const submitCart = async () => {
    if (checkoutBusy) return;
    if (!user) { setCartOpen(false); setAccountOpen(true); return; }
    setCheckoutBusy(true);
    try {
      const id = await placeOrder(cart, checkoutId.current);
      setCart({}); checkoutId.current = crypto.randomUUID();
      setSnackbar({ message: `Order #${id.slice(0,8)} paid. Check Account for restaurant acceptance.` });
      setCartOpen(false);
    } catch (e) { setSnackbar({ message: errorMessage(e) }); }
    finally { setCheckoutBusy(false); }
  };
  const isHome = location.pathname === '/';
  const cartCount = Object.values(cart).reduce((total, value) => total + value, 0);
  const cartTotal = dishes.reduce((total, item) => total + item.price * (cart[item.id] || 0), 0);
  const activeOverlay = selectedCategory || selectedDish || searchOpen || accountOpen || cartOpen;

  useEffect(() => {
    if (!snackbar) return;
    const timer = window.setTimeout(() => setSnackbar(null), 4200);
    return () => window.clearTimeout(timer);
  }, [snackbar]);
  useEffect(() => { localStorage.setItem('raaha-theme', isDark ? 'dark' : 'light'); }, [isDark]);
  useEffect(() => { document.body.style.overflow = activeOverlay ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [activeOverlay]);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => { if (event.key === 'Escape') { setSelectedCategory(null); setSelectedDish(null); setSearchOpen(false); setAccountOpen(false); setCartOpen(false); } };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);
  useEffect(() => {
    const section = (location.state as { section?: string } | null)?.section;
    if (section) { const timer = window.setTimeout(() => document.getElementById(section)?.scrollIntoView({ behavior: 'smooth' }), 80); return () => window.clearTimeout(timer); }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname, location.state]);
  useEffect(() => {
    const update = () => {
      // The home header belongs to the post-film hero, not the film's scroll track.
      const threshold = isHome ? (document.getElementById('menu')?.offsetTop ?? 160) - 100 : 160;
      setScrolled(window.scrollY > threshold);
      if (!isHome) return;
      const position = window.scrollY + window.innerHeight * 0.35;
      const section = ['contact', 'service', 'about', 'menu', 'home'].find((id) => { const node = document.getElementById(id); return node && node.offsetTop <= position; });
      setActiveSection(section || 'home');
    };
    update(); window.addEventListener('scroll', update, { passive: true }); window.addEventListener('resize', update);
    return () => { window.removeEventListener('scroll', update); window.removeEventListener('resize', update); };
  }, [isHome]);

  const goSection = (id: string) => { if (isHome) document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }); else navigate('/', { state: { section: id } }); };
  const goCategory = (id: string) => { setSelectedCategory(null); navigate(`/menu/${id}`); };
  const goDish = (id: string) => { setSelectedDish(null); setSearchOpen(false); navigate(`/order/${id}`); };
  const addToCart = (id: string, quantity: number) => {
    if (!cartReady) { setSnackbar({ message: 'Cart is loading. Please wait.' }); return; }
    const dishItem = getDish(id);
    setCart((previous) => ({ ...previous, [id]: Math.min(20, (previous[id] || 0) + quantity) }));
    setSnackbar({
      message: dishItem ? `Added ${quantity} × ${dishItem.name} to cart` : 'Added item to cart',
      actionLabel: 'View cart',
    });
  };
  const updateCart = (id: string, delta: number) => setCart((previous) => ({ ...previous, [id]: Math.min(20, Math.max(0, (previous[id] || 0) + delta)) }));
  const query = searchTerm.trim().toLowerCase();
  const searchResults = query ? dishes.filter((dish) => dish.name.toLowerCase().includes(query) || getCategory(dish.categoryId)?.name.toLowerCase().includes(query)) : dishes.slice(0, 5);
  const previewCategory = selectedCategory ? getCategory(selectedCategory) : undefined;
  const previewDish = selectedDish ? getDish(selectedDish) : undefined;
  const mainNavItems: [string, string][] = [['Home', 'home'], ['Menu', 'menu'], ['About', 'about'], ['Service', 'service'], ['Contact', 'contact']];
  const scrollNavItems: [string, string][] = [['Home', 'home'], ['Menu', 'menu'], ['About', 'about'], ['Service', 'service'], ['Contact', 'contact']];
  const filmIntro = isHome && !filmFinished;
  const headerHidden = scrolled || filmIntro;
  const scrollNavVisible = scrolled && !filmIntro;
  const isLightBackdrop = !isDark && (!isHome || filmFinished);
  const isNavItemActive = (id: string) => isHome ? activeSection === id : (location.pathname.includes('menu') || location.pathname.includes('order')) && id === 'menu';

  return <div className={`site ${isDark ? 'theme-dark' : ''} ${filmIntro ? 'is-film-intro' : ''}`}>
    <header className={`site-header ${isHome ? 'home-header' : ''} ${isLightBackdrop ? 'glass-light' : 'glass-dark'} ${headerHidden ? 'is-scrolled-away' : ''}`} aria-hidden={headerHidden} inert={headerHidden}>
      <div className="header-inner shell">
        <Brand tabIndex={headerHidden ? -1 : 0} onClick={() => goSection('home')} />
        <nav className="nav-links" aria-label="Main navigation">
          {mainNavItems.map(([label, id]) => (
            <button key={id} tabIndex={headerHidden ? -1 : 0} className={isNavItemActive(id) ? 'active' : ''} onClick={() => goSection(id)}>
              {label}
            </button>
          ))}
        </nav>
        <div className="header-actions">
          <button
            tabIndex={headerHidden ? -1 : 0}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Light mode' : 'Dark mode'}
            onClick={() => setIsDark((value) => !value)}
          >
            {isDark ? <Sun size={19} strokeWidth={1.75} /> : <Moon size={19} strokeWidth={1.75} />}
          </button>
          <button
            tabIndex={headerHidden ? -1 : 0}
            aria-label="Account"
            title="Account"
            onClick={() => setAccountOpen(true)}
          >
            <UserRound size={19} strokeWidth={1.75} />
          </button>
          <button
            tabIndex={headerHidden ? -1 : 0}
            aria-label={`Cart, ${cartCount} items`}
            title="Cart"
            className="bag-btn"
            onClick={() => setCartOpen(true)}
          >
            <ShoppingBag size={19} strokeWidth={1.75} />
            {cartCount > 0 && <span>{cartCount}</span>}
          </button>
        </div>
      </div>
    </header>

    <nav className={`scroll-nav-pill ${scrollNavVisible ? 'is-visible' : ''}`} aria-label="Scrolling navigation" aria-hidden={!scrollNavVisible} inert={!scrollNavVisible}>
      {scrollNavItems.map(([label, id]) => (
        <button key={id} tabIndex={scrollNavVisible ? 0 : -1} className={isNavItemActive(id) ? 'active' : ''} onClick={() => goSection(id)}>
          {label}
        </button>
      ))}
    </nav>

    <Routes><Route path="/admin" element={<Admin />} /><Route path="/" element={<HomePage onCategory={setSelectedCategory} onDish={setSelectedDish} onSection={goSection} onSearch={() => { setSearchTerm(''); setSearchOpen(true); }} filmFinished={filmFinished} onFilmFinishedChange={setFilmFinished} />} /><Route path="/menu/:categoryId" element={<CategoryPage onDish={setSelectedDish} />} /><Route path="/order/:dishId" element={<OrderPage onAdd={addToCart} />} /><Route path="*" element={<NotFound />} /></Routes>

    <footer className="footer"><div className="shell footer-top"><div><Brand onClick={() => goSection('home')} /><p>Good food. Good company.<br />Madurai, always.</p></div><div><span>COME FIND US</span><p>{ADDRESS}</p><a href={MAP_URL} target="_blank" rel="noreferrer">Directions <ArrowUpRight size={15} /></a></div><div><span>REACH OUT</span><a href={`tel:+${PHONE}`}>{DISPLAY_PHONE}</a><a href={`https://wa.me/${PHONE}`} target="_blank" rel="noreferrer">WhatsApp us</a><small>Email: not provided</small></div><div><span>OPEN HOURS</span><p>Daily<br />11:30 AM - 11:30 PM</p><a href={INSTAGRAM} target="_blank" rel="noreferrer"><Camera size={17} /> Instagram</a></div></div><div className="shell footer-bottom"><span>© Raaha Restaurant &amp; Grill, Madurai.</span><span>Menu prices from May 2026 print menu. Please confirm current details before ordering.</span></div></footer>
    <div className="mobile-quick" inert={filmIntro} aria-hidden={filmIntro}><a href={`tel:+${PHONE}`}><Phone size={17} /> Call now</a><a href={MAP_URL} target="_blank" rel="noreferrer"><Navigation size={17} /> Directions</a></div>

    {previewCategory && (
      <Modal onClose={() => setSelectedCategory(null)} label={`${previewCategory.name} category`} className="preview-dialog glass-dialog">
        <div className="preview-media">
          <img className="preview-image" src={previewCategory.image} alt={`Illustrative food for ${previewCategory.name}`} />
          <span className="preview-media-badge glass-pill-tag">{getCategoryDishes(previewCategory.id).length} DISHES</span>
        </div>
        <div className="preview-copy">
          <span className="eyebrow">FOOD CATEGORY</span>
          <h2>{previewCategory.name}<em>.</em></h2>
          <p>{previewCategory.note} Includes {getCategoryDishes(previewCategory.id).length} dishes from our menu:</p>
          <div className="preview-dish-chips">
            {getCategoryDishes(previewCategory.id).map((item) => (
              <button key={item.id} className="preview-chip" onClick={() => { setSelectedCategory(null); setSelectedDish(item.id); }}>
                <span>{item.name}</span>
                <small>{formatPrice(item.price)}</small>
              </button>
            ))}
          </div>
          <button className="btn btn-dark" onClick={() => goCategory(previewCategory.id)}>View menu <ArrowUpRight size={18} /></button>
        </div>
      </Modal>
    )}
    {previewDish && (
      <Modal onClose={() => setSelectedDish(null)} label={`${previewDish.name} details`} className="preview-dialog glass-dialog">
        <div className="preview-media">
          <img className="preview-image" src={previewDish.image} alt={`Illustrative photograph for ${previewDish.name}`} />
          <span className="preview-media-badge glass-pill-tag">
            <i className={`glass-diet-dot ${previewDish.dietary}`} aria-hidden="true" />
            {getCategory(previewDish.categoryId)?.name}
          </span>
        </div>
        <div className="preview-copy">
          <span className="eyebrow">{getCategory(previewDish.categoryId)?.name.toUpperCase()}</span>
          <h2>{previewDish.name}<em>.</em></h2>
          <div className="preview-meta">
            <DietaryMark type={previewDish.dietary} />
            <strong>{formatPrice(previewDish.price)}</strong>
          </div>
          <p>{previewDish.portion ? `Menu portion: ${previewDish.portion}.` : 'See more details and ordering options.'}</p>
          <div className="preview-actions">
            <button className="btn btn-dark" onClick={() => goDish(previewDish.id)}>Order now <ArrowUpRight size={18} /></button>
            <button className="btn btn-outline" onClick={() => { setSelectedDish(null); addToCart(previewDish.id, 1); }}>Add to cart</button>
          </div>
        </div>
      </Modal>
    )}
    {searchOpen && <Modal onClose={() => setSearchOpen(false)} label="Search menu" className="search-dialog"><span className="eyebrow">FIND SOMETHING GOOD</span><h2>Search the menu.</h2><div className="search-field"><Search size={20} /><input aria-label="Search dishes or categories" autoFocus value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Try mandi, BBQ, kunafa..." /></div><div className="search-results">{searchResults.length ? searchResults.slice(0, 8).map((dish) => <button key={dish.id} onClick={() => goDish(dish.id)}><img src={dish.image} alt="" /><span><strong>{dish.name}</strong><small>{getCategory(dish.categoryId)?.name}</small></span><b>{formatPrice(dish.price)}</b><ArrowUpRight size={17} /></button>) : <p>No dishes found. Try another name or category.</p>}</div></Modal>}
    {accountOpen && <Modal onClose={() => setAccountOpen(false)} label="Your account" className="account-dialog"><Account onNavigate={() => setAccountOpen(false)} /></Modal>}
    {cartOpen && <div className="modal-backdrop" onMouseDown={() => setCartOpen(false)}><aside className="cart-drawer" role="dialog" aria-modal="true" aria-label="Your cart" onMouseDown={(event) => event.stopPropagation()}><div className="cart-header"><div><span className="eyebrow">YOUR SELECTION</span><h2>Your cart <small>({cartCount})</small></h2></div><button onClick={() => setCartOpen(false)} aria-label="Close cart"><X size={22} /></button></div><div className="cart-list">{cartCount ? dishes.filter((dish) => cart[dish.id] > 0).map((dish) => <div className="cart-line" key={dish.id}><img src={dish.image} alt="" /><div><strong>{dish.name}</strong><small>{formatPrice(dish.price)}</small><div className="cart-qty"><button onClick={() => updateCart(dish.id, -1)} aria-label={`Remove one ${dish.name}`}><Minus size={15} /></button>{cart[dish.id]}<button onClick={() => updateCart(dish.id, 1)} aria-label={`Add one ${dish.name}`}><Plus size={15} /></button></div></div></div>) : <div className="empty-cart"><ShoppingBag size={34} strokeWidth={1.3} /><h3>Nothing in the cart yet.</h3><p>Explore the Raaha menu and find something good.</p><button className="btn btn-dark" onClick={() => { setCartOpen(false); goSection('menu'); }}>Explore menu <ArrowRight size={17} /></button></div>}</div>{cartCount > 0 && <div className="cart-footer"><div><span>Estimated subtotal</span><strong>{formatPrice(cartTotal)}</strong></div><p>Final prices and availability are confirmed by Raaha. Razorpay processes payments. Supabase verifies payment before marking an order paid.</p><button className="btn btn-dark" disabled={checkoutBusy || !cartReady || !supabase} onClick={() => void submitCart()}>{checkoutBusy ? 'Processing payment…' : user ? 'Pay securely with Razorpay' : 'Sign in to place order'} <ArrowUpRight size={18} /></button>{cartError && <p role="alert">Cart sync failed: {cartError}</p>}</div>}</aside></div>}

    {snackbar && (
      <div className="m3-snackbar" role="status" aria-live="polite">
        <span>{snackbar.message}</span>
        <div>
          {snackbar.actionLabel && (
            <button
              type="button"
              className="m3-snackbar-action"
              onClick={() => {
                setSnackbar(null);
                setCartOpen(true);
              }}
            >
              {snackbar.actionLabel}
            </button>
          )}
          <button type="button" className="m3-snackbar-close" onClick={() => setSnackbar(null)} aria-label="Dismiss message">
            <X size={16} />
          </button>
        </div>
      </div>
    )}
  </div>;
}

export default function App() { return <BackendProvider><HashRouter><Site /></HashRouter></BackendProvider>; }
