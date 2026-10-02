import { useEffect, useMemo, useState } from 'react';
import {
  MAP_SIZE, TICK_MS, UNIT_BLUEPRINTS, TOWER_BLUEPRINT, TOWER_SLOTS,
  terrainFor, clamp, createInitialGame, advanceGame, produceUnit,
  buildTower, toggleRun,
} from './game/engine.js';

function HealthBar({ current, max }) {
  const pct = clamp((current / max) * 100, 0, 100);
  return (
    <div className="health" title={`${current}/${max}`}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

function StatCard({ icon, label, value, accent }) {
  return (
    <div className="stat-card" style={{ '--accent': accent }}>
      <span className="stat-icon" aria-hidden="true">{icon}</span>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

export default function App() {
  const [game, setGame] = useState(createInitialGame);
  useEffect(() => {
    if (!game.running) return undefined;
    const timer = setInterval(() => setGame(advanceGame), TICK_MS);
    return () => clearInterval(timer);
  }, [game.running]);

  const entitiesByCell = useMemo(() => {
    const map = new Map();
    const add = (entity, kind) => map.set(`${entity.x}-${entity.y}`, { ...entity, kind });
    Object.entries(game.bases).forEach(([team, base]) => add({ ...base, team }, 'base'));
    game.towers.forEach((tower) => add(tower, 'tower'));
    game.units.forEach((unit) => add(unit, 'unit'));
    return map;
  }, [game]);

  const produce = (type) => setGame((current) => produceUnit(current, type));
  const constructTower = (slot) => setGame((current) => buildTower(current, slot));
  const toggle = () => setGame(toggleRun);
  const restart = () => setGame(createInitialGame());

  const playerUnits = game.units.filter((unit) => unit.team === 'player').length;
  const enemyUnits = game.units.filter((unit) => unit.team === 'enemy').length;

  return (
    <main className="app-shell">
      <section className="hero-panel">
        <div>
          <p className="eyebrow">Kaplan Strateji</p>
          <h1>Kare Tabanlı RTS Savaş Simülatörü</h1>
          <p className="subtitle">Altın ve enerji topla, birlik üret, kule kur ve yapay zekalı düşmanı üssüne varmadan durdur.</p>
        </div>
        <div className="hero-actions">
          <button className="primary" onClick={toggle} disabled={Boolean(game.winner)}>{game.running ? <span aria-hidden="true">⏸</span> : <span aria-hidden="true">▶</span>}{game.running ? 'Duraklat' : 'Başlat'}</button>
          <button onClick={restart}><span aria-hidden="true">↻</span>Yeniden Başlat</button>
        </div>
      </section>

      <section className="dashboard">
        <StatCard icon="🪙" label="Altın" value={game.resources.gold} accent="#f7c948" />
        <StatCard icon="⚡" label="Enerji" value={game.resources.energy} accent="#38bdf8" />
        <StatCard icon="⚔️" label="Kaplan Birliği" value={playerUnits} accent="#fb7185" />
        <StatCard icon="🤖" label="Düşman Birliği" value={enemyUnits} accent="#a78bfa" />
        <StatCard icon="⭐" label="Seviye" value={game.level} accent="#fbbf24" />
        <StatCard icon="⏳" label="Dalgaya Kalan Tur" value={Math.max(0, game.nextEnemyWave - game.tick)} accent="#2dd4bf" />
      </section>

      <section className="battle-layout">
        <aside className="control-panel">
          <h2><span aria-hidden="true">🏭</span> Üretim Merkezi</h2>
          {Object.entries(UNIT_BLUEPRINTS).map(([type, unit]) => (
            <button className="production-card" key={type} onClick={() => produce(type)} disabled={Boolean(game.winner)}>
              <span className="unit-icon">{unit.icon}</span>
              <span><strong>{unit.label}</strong><small>{unit.gold} altın · {unit.energy} enerji · {unit.attack} saldırı</small></span>
            </button>
          ))}
          <div className="tower-box">
            <h3><span aria-hidden="true">🛡️</span> Savunma Kuleleri</h3>
            <p>Haritadaki mavi inşa noktalarına tıklayarak kule kur.</p>
            <small>Maliyet: {TOWER_BLUEPRINT.gold} altın · {TOWER_BLUEPRINT.energy} enerji</small>
          </div>
          <div className="tower-box">
            <h3>⛏️ Altın Madenleri</h3>
            <p>Birliklerin madenin üzerinde veya bitişiğindeyken her tur altın toplar. Madenler tükenir.</p>
            <small>Kalan altın: {game.mines.reduce((sum, mine) => sum + mine.amount, 0)}</small>
          </div>
          <div role="status" className={`status ${game.winner ? 'winner' : ''}`}>{game.message}</div>
        </aside>

        <div className="map-wrap">
          <div className="map-grid">
            {Array.from({ length: MAP_SIZE * MAP_SIZE }, (_, index) => {
              const x = index % MAP_SIZE;
              const y = Math.floor(index / MAP_SIZE);
              const entity = entitiesByCell.get(`${x}-${y}`);
              const terrain = terrainFor(x, y);
              const buildSlot = TOWER_SLOTS.find((slot) => slot.x === x && slot.y === y);
              const explosion = game.explosions.find((boom) => boom.x === x && boom.y === y);
              const mine = game.mines.find((item) => item.x === x && item.y === y);
              return (
                <button
                  key={`${x}-${y}`}
                  className={`tile ${terrain} ${entity ? entity.team : ''} ${buildSlot ? 'build-slot' : ''}`}
                  onClick={() => buildSlot && constructTower(buildSlot)}
                  aria-label={`Kare ${x}, ${y}${mine ? `, maden ${mine.amount} altın` : ''}${buildSlot ? ', kule inşa noktası' : ''}`}
                  disabled={Boolean(game.winner)}
                >
                  {mine && mine.amount > 0 && <span className="mine-marker">⛏️<small>{mine.amount}</small></span>}
                  {buildSlot && !entity && <span className="slot-dot">+</span>}
                  {entity && (
                    <span className={`entity ${entity.kind}`}>
                      <span>{entity.kind === 'base' ? entity.icon : entity.kind === 'tower' ? TOWER_BLUEPRINT.icon : UNIT_BLUEPRINTS[entity.type].icon}</span>
                      <HealthBar current={entity.hp} max={entity.maxHp} />
                    </span>
                  )}
                  {explosion && <span className="explosion">💥</span>}
                </button>
              );
            })}
          </div>
        </div>

        <aside className="intel-panel">
          <h2><span aria-hidden="true">📡</span> Mini Harita</h2>
          <div className="mini-map">
            {Array.from({ length: MAP_SIZE * MAP_SIZE }, (_, index) => {
              const x = index % MAP_SIZE;
              const y = Math.floor(index / MAP_SIZE);
              const entity = entitiesByCell.get(`${x}-${y}`);
              return <span key={`${x}-${y}`} className={entity ? `mini ${entity.team}` : `mini ${terrainFor(x, y)}`} />;
            })}
          </div>
          <div className="base-cards">
            {Object.entries(game.bases).map(([team, base]) => (
              <article key={team} className={`base-card ${team}`}>
                <strong>{base.icon} {base.label}</strong>
                <HealthBar current={base.hp} max={base.maxHp} />
                <small>{base.hp}/{base.maxHp} can</small>
              </article>
            ))}
          </div>
          <div className="legend">
            <span><i className="legend-player" /> Kaplan</span>
            <span><i className="legend-enemy" /> Düşman</span>
            <span><i className="legend-ore" /> Kaynak</span>
          </div>
        </aside>
      </section>
    </main>
  );
}
