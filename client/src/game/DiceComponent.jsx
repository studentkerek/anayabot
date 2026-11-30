import React from 'react';
import { useApp } from '../context/AppContext';

const DICE_DOTS = {
  1: [[50, 50]],
  2: [[25, 25], [75, 75]],
  3: [[25, 25], [50, 50], [75, 75]],
  4: [[25, 25], [75, 25], [25, 75], [75, 75]],
  5: [[25, 25], [75, 25], [50, 50], [25, 75], [75, 75]],
  6: [[25, 20], [75, 20], [25, 50], [75, 50], [25, 80], [75, 80]]
};

function DiceComponent({ value, canRoll, onRoll, isRolling }) {
  const { t } = useApp();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
      <div
        onClick={canRoll && !isRolling ? onRoll : undefined}
        className={isRolling ? 'dice-rolling' : ''}
        style={{
          width: '76px', height: '76px', background: 'linear-gradient(135deg, #ffffff 0%, #f2f6fb 100%)', borderRadius: '18px',
          border: canRoll && !isRolling ? '4px solid #f5b400' : '3px solid rgba(0,0,0,0.08)', cursor: canRoll && !isRolling ? 'pointer' : 'default',
          position: 'relative', boxShadow: canRoll && !isRolling ? '0 0 18px rgba(245, 180, 0, 0.35), 0 6px 18px rgba(0,0,0,0.12)' : '0 4px 14px rgba(0,0,0,0.12)', transition: 'all 0.2s ease', userSelect: 'none'
        }}
      >
        {value ? DICE_DOTS[value]?.map(([x, y], i) => (
          <div key={i} style={{ position: 'absolute', width: '12px', height: '12px', borderRadius: '50%', background: '#1e2c3a', left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)' }} />
        )) : (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem' }}>🎲</div>
        )}
      </div>

      {canRoll && !isRolling && <button onClick={onRoll} className="btn btn-gold" style={{ padding: '0.5rem 1.5rem', fontSize: '0.9rem' }}>🎲 {t('rollDice')}</button>}
      {isRolling && <span style={{ color: '#f5b400', fontSize: '0.85rem', fontWeight: '600' }}>{t('rolling')}</span>}
      {!canRoll && !isRolling && <span style={{ color: 'var(--color-muted)', fontSize: '0.8rem' }}>{t('waitingForTurn')}</span>}
    </div>
  );
}

export default DiceComponent;
