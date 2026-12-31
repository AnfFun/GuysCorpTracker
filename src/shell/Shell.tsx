import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { Assistant } from '../assistant/Assistant';
import { useAuth } from '../auth/AuthProvider';
import { useData } from '../data/DataProvider';
import { plural } from '../lib/format';
import { PLATFORMS } from '../lib/platforms';
import { SettingsDialog } from '../settings/SettingsDialog';
import { Brand } from '../ui/Brand';
import { Icon } from '../ui/Icon';
import { useTravel } from '../ui/motion';

const clockFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Kyiv' });

/** The second line: tools that don't belong to one farm. It lives here, not in the `lines` table, whose lines hold bots. */
const TOOLS = { name: 'Automatisation', ink: '#6f93a6', paths: ['/ah-batch', '/scripts', '/transfer'] };

/** The pages in the order they stand on their lines. */
const ORDER = ['/dashboard', '/deals', '/computer', ...TOOLS.paths, '/profile'];

const RAIL = 'rail';
/** Whether this browser keeps the rail folded into a strip of icons, so the page gets its width. */
function useMini(): [boolean, () => void] {
  const [mini, setMini] = useState(() => localStorage.getItem(RAIL) === 'mini');
  const toggle = () => {
    setMini(!mini);
    try {
      localStorage.setItem(RAIL, mini ? 'full' : 'mini');
    } catch { /* storage is full or off: the choice lasts until the page is left */ }
  };
  return [mini, toggle];
}

function useKyivClock() {
  const [now, setNow] = useState(() => clockFmt.format(new Date()));
  useEffect(() => {
    const t = setInterval(() => setNow(clockFmt.format(new Date())), 15000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function Shell({ children }: { children: ReactNode }) {
  const { me, signOut } = useAuth();
  const { data } = useData();
  const clock = useKyivClock();
  const loc = useLocation();
  const [mini, toggleRail] = useMini();
  const [menu, setMenu] = useState(false);
  const [cfg, setCfg] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const who = useRef<HTMLDivElement>(null);
  const tools = TOOLS.paths.includes(loc.pathname);
  // Which way this page lies from the last one: it comes from that side. The first one comes from nowhere.
  const [trip, setTrip] = useState({ to: loc.pathname, way: 0 });
  if (trip.to !== loc.pathname) setTrip({ to: loc.pathname, way: ORDER.indexOf(loc.pathname) < ORDER.indexOf(trip.to) ? -1 : 1 });
  const rail = useRef<HTMLElement>(null), bar = useRef<HTMLElement>(null), line = tools ? TOOLS.name : '';
  useTravel(rail, loc.pathname, line, '::before');
  useTravel(bar, loc.pathname, line, '::after');
  const activeBots = data.bots.filter((b) => !b.archived_at).length;

  useEffect(() => setMenu(false), [loc.pathname]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    const onDown = (e: MouseEvent) => {
      const t = e.target as Element;
      if (!t.closest('.who') && !t.closest('#more')) setMenu(false);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('mousedown', onDown);
    };
  }, []);

  const openCfg = () => {
    setMenu(false);
    setCfg(true);
  };

  return (
    <div className={mini ? 'app mini' : 'app'}>
      <aside className="rail" id="rail" aria-label="Network" ref={rail}>
        <Link className="brand" to="/dashboard" title={mini ? 'Dashboard' : undefined}><Brand /></Link>
        <div className="rs">
          <h2>Lines</h2>
          <div className="lines">
            {data.lines.map((l) => (
              <Link className={tools ? 'ln' : 'ln on'} key={l.id} to="/dashboard" title={mini ? l.name : undefined} aria-current={tools ? undefined : 'true'}>
                <i />
                <span><b>{l.name}</b><small>{activeBots} {plural(activeBots, ['station', 'stations'])} · active</small></span>
              </Link>
            ))}
            <Link className={tools ? 'ln on' : 'ln'} to={TOOLS.paths[0]} title={mini ? TOOLS.name : undefined} aria-current={tools ? 'true' : undefined} style={{ '--c': TOOLS.ink } as CSSProperties}>
              <i />
              <span><b>{TOOLS.name}</b><small>{TOOLS.paths.length} stations · active</small></span>
            </Link>
          </div>
        </div>
        <div className="rs">
          <h2>Line stations</h2>
          {tools ? (
            <ul className="stns" style={{ '--c': TOOLS.ink } as CSSProperties}>
              <li><NavLink to="/ah-batch" title={mini ? 'AH batch helper' : undefined}><Icon name="batch" size={22} /><span>AH batch helper</span></NavLink></li>
              <li><NavLink to="/scripts" title={mini ? 'Scripts' : undefined}><Icon name="script" size={22} /><span>Scripts</span></NavLink></li>
              <li><NavLink to="/transfer" title={mini ? 'File transfer' : undefined}><Icon name="transfer" size={22} /><span>File transfer</span></NavLink></li>
            </ul>
          ) : (
            <ul className="stns">
              <li><NavLink to="/dashboard" title={mini ? 'Dashboard' : undefined}><Icon name="dash" size={22} /><span>Dashboard</span></NavLink></li>
              <li><NavLink to="/deals" title={mini ? 'Deals' : undefined}><Icon name="deals" size={22} /><span>Deals</span></NavLink></li>
              <li><NavLink to="/computer" title={mini ? 'Computer' : undefined}><Icon name="pc" size={22} /><span>Computer</span></NavLink></li>
            </ul>
          )}
        </div>
        <div className="rfoot">
          <div className="sys"><b><i className="live" />{PLATFORMS.map((p) => p.name).join(', ')}</b><span>manual entry</span></div>
          <div className="clock"><b>{clock}</b><span>Kyiv</span></div>
        </div>
      </aside>

      <main style={{ '--way': trip.way } as CSSProperties}>
        <header className={'top' + (scrolled ? ' scrolled' : '')}>
          <button className="ib fold" type="button" aria-label="Side panel" title={mini ? 'Unfold the side panel' : 'Fold the side panel'} aria-expanded={!mini} aria-controls="rail" onClick={toggleRail}>
            <Icon name="rail" size={22} />
          </button>
          <Link className="brand" to="/dashboard"><Brand size={34} /></Link>
          <div className="who" ref={who}>
            <button className="ib" type="button" aria-label="Settings" onClick={openCfg}><Icon name="cfg" size={22} /></button>
            <button className="me" type="button" aria-haspopup="true" aria-expanded={menu} aria-label="Account" onClick={() => setMenu(!menu)}>
              <span className="rd you">{me?.initial}</span><span className="mn">{me?.display_name}</span>
            </button>
            {menu && (
              <div className="menu">
                <Link to="/profile">My profile</Link>
                <button type="button" onClick={openCfg}>Settings</button>
                <hr />
                <button type="button" onClick={() => void signOut()}>Sign out</button>
              </div>
            )}
          </div>
        </header>
        {children}
      </main>

      <nav className="bbar" aria-label="Sections" ref={bar}>
        {/* The bar has no room for both lines: it shows the stations of one and a way to the other. */}
        {tools ? (
          <>
            <NavLink to="/ah-batch"><Icon name="batch" size={22} />Batches</NavLink>
            <NavLink to="/scripts"><Icon name="script" size={22} />Scripts</NavLink>
            <NavLink to="/transfer"><Icon name="transfer" size={22} />Files</NavLink>
            <Link to="/dashboard" aria-label="Line WoWForever"><Icon name="line" size={22} />WoW</Link>
          </>
        ) : (
          <>
            <NavLink to="/dashboard"><Icon name="dash" size={22} />Dashboard</NavLink>
            <NavLink to="/deals"><Icon name="deals" size={22} />Deals</NavLink>
            <NavLink to="/computer"><Icon name="pc" size={22} />Computer</NavLink>
            <Link to={TOOLS.paths[0]} aria-label={`Line ${TOOLS.name}`}><Icon name="line" size={22} />Auto</Link>
          </>
        )}
        <button type="button" id="more" aria-label="Menu" aria-expanded={menu} onClick={() => { setMenu(!menu); window.scrollTo({ top: 0 }); }}>
          <Icon name="menu" size={22} />More
        </button>
      </nav>

      <Assistant />
      <SettingsDialog open={cfg} onClose={() => setCfg(false)} />
    </div>
  );
}
