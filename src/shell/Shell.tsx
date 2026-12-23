import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { useData } from '../data/DataProvider';
import { plural } from '../lib/format';
import { SettingsDialog } from '../settings/SettingsDialog';
import { Brand } from '../ui/Brand';
import { Icon } from '../ui/Icon';

const clockFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Kyiv' });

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
  const [menu, setMenu] = useState(false);
  const [cfg, setCfg] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const who = useRef<HTMLDivElement>(null);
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
    <div className="app">
      <aside className="rail" aria-label="Network">
        <Link className="brand" to="/dashboard"><Brand /></Link>
        <div className="rs">
          <h2>Lines</h2>
          <div className="lines">
            {data.lines.map((l) => (
              <div className="ln on" key={l.id}>
                <i />
                <span><b>{l.name}</b><small>{activeBots} {plural(activeBots, ['station', 'stations'])} · active</small></span>
              </div>
            ))}
          </div>
        </div>
        <div className="rs">
          <h2>Line stations</h2>
          <ul className="stns">
            <li><NavLink to="/dashboard">Dashboard</NavLink></li>
            <li><NavLink to="/farm">Gold farm</NavLink></li>
            <li><NavLink to="/deals">G2G deals</NavLink></li>
            <li><NavLink to="/transfer">File transfer</NavLink></li>
          </ul>
        </div>
        <div className="rfoot">
          <div className="sys"><b><i className="live" />G2G</b><span>manual entry</span></div>
          <div className="clock"><b>{clock}</b><span>Kyiv</span></div>
        </div>
      </aside>

      <main>
        <header className={'top' + (scrolled ? ' scrolled' : '')}>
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

      <nav className="bbar" aria-label="Sections">
        <NavLink to="/dashboard"><Icon name="dash" size={22} />Dashboard</NavLink>
        <NavLink to="/farm"><Icon name="farm" size={22} />Farm</NavLink>
        <NavLink to="/deals"><Icon name="deals" size={22} />Deals</NavLink>
        <NavLink to="/transfer"><Icon name="transfer" size={22} />Files</NavLink>
        <button type="button" id="more" aria-label="Menu" aria-expanded={menu} onClick={() => { setMenu(!menu); window.scrollTo({ top: 0 }); }}>
          <Icon name="menu" size={22} />More
        </button>
      </nav>

      <SettingsDialog open={cfg} onClose={() => setCfg(false)} />
    </div>
  );
}
