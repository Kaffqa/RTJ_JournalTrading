import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  calcPsychologyCorrelation,
  formatMoneySigned,
  hasPlanAccess,
  todayIso,
} from '@/core/calc/tradingMath';
import { useAppState } from '@/core/state/AppStateContext';
import { useAuthSession } from '@/core/state/AuthSessionContext';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { StatCard } from '@/shared/ui/Charts';
import { GlassSelect } from '@/shared/ui/GlassSelect';
import { Modal } from '@/shared/ui/Modal';
import { useToast } from '@/shared/ui/ToastContext';
import { UpgradePromptBanner } from '@/shared/ui/UpgradePromptBanner';

const EMOTIONS = [
  'Disciplined',
  'Calm',
  'Confident',
  'Fearful',
  'Greedy',
  'Revenge Trading',
  'Gambling',
  'Frustrated',
];

export const PsychologyPage: React.FC = () => {
  const { state, trades, addPsychologyLog } = useAppState();
  const { L } = useTranslation();
  const { toast } = useToast();
  const { openCheckout } = useAuthSession();
  const navigate = useNavigate();
  const hasPlus = hasPlanAccess(state.settings, 'plus');

  const [modalOpen, setModalOpen] = useState(false);
  const [date, setDate] = useState(todayIso());
  const [emo, setEmo] = useState('Disciplined');
  const [score, setScore] = useState(8);
  const [revenge, setRevenge] = useState(false);
  const [note, setNote] = useState('');

  const corr = useMemo(() => calcPsychologyCorrelation(trades), [trades]);
  const fm = (v: number) => formatMoneySigned(v, state.cur);

  const handleSave = () => {
    addPsychologyLog({ date, emo, score, revenge, note: note.trim() });
    setModalOpen(false);
    setNote('');
    toast(L('Refleksi psikologi berhasil disimpan!', 'Psychology reflection saved!'));
  };

  return (
    <div>
      <div className="row sp" style={{ marginBottom: 14 }}>
        <div>
          <b style={{ fontSize: 18 }}>Psychology Journal &amp; Mindset Tracker</b>
          <div className="sm">
            {L(
              'Kendalikan emosi, pantau disiplin trading, dan eliminasi revenge trading.',
              'Master emotions, track trading discipline, and eliminate revenge trading.'
            )}
          </div>
        </div>
        <button
          type="button"
          className="btn y"
          onClick={() => {
            if (!hasPlus) {
              openCheckout('plus', 'month');
              return;
            }
            setModalOpen(true);
          }}
        >
          + {L('Check-in Psikologi Hari Ini', 'Check-in Today')}
        </button>
      </div>

      {!hasPlus && (
        <UpgradePromptBanner
          requiredPlan="plus"
          title={L('Psikologi Trading (Paket Plus)', 'Trading Psychology (Plus Plan)')}
          description={L(
            'Riwayat log psikologi lama tetap dapat dibaca. Upgrade ke Plus untuk mencatat refleksi emosi & evaluasi disiplin harian.',
            'Existing psychology logs remain readable. Upgrade to Plus to record daily emotion reflections and discipline check-ins.'
          )}
        />
      )}

      <div className="grid g4" style={{ marginBottom: 16 }}>
        <StatCard label="Discipline Win Rate" value={`${corr.dWr}%`} tone="gn" />
        <StatCard label="Emotional Win Rate" value={`${corr.eWr}%`} tone="rd" />
        <StatCard
          label="Discipline Net P&L"
          value={fm(corr.dPnl)}
          tone={corr.dPnl >= 0 ? 'gn' : 'rd'}
        />
        <StatCard
          label="Emotional Net P&L"
          value={fm(corr.ePnl)}
          tone={corr.ePnl >= 0 ? 'gn' : 'rd'}
        />
      </div>

      <div className="grid ge" style={{ marginBottom: 16 }}>
        <div className="card">
          <b>{L('Korelasi Emosi vs Performa Trading', 'Emotion vs Trading Performance Correlation')}</b>
          <p className="sm" style={{ margin: '6px 0 14px' }}>
            {L(
              'Data membuktikan bahwa mengeksekusi trading dalam kondisi disiplin menghasilkan win rate dan rasio profit yang jauh lebih konsisten.',
              'Data proves that trading in a disciplined state produces significantly higher win rate and profitability.'
            )}
          </p>
          <div className="grid ge" style={{ gap: 10 }}>
            <div style={{ background: 'var(--sf2)', padding: 14, borderRadius: 14 }}>
              <span className="lab">{L('Trading Disiplin', 'Disciplined Trading')}</span>
              <div className="big gn">{corr.discTrades.length} Trade</div>
              <div className="sm" style={{ marginTop: 6 }}>
                Win Rate: <b>{corr.dWr}%</b> · Net: <b>{fm(corr.dPnl)}</b>
              </div>
            </div>
            <div style={{ background: 'var(--sf2)', padding: 14, borderRadius: 14 }}>
              <span className="lab">{L('Trading Emosional / FOMO', 'Emotional / FOMO Trading')}</span>
              <div className="big rd">{corr.emoTrades.length} Trade</div>
              <div className="sm" style={{ marginTop: 6 }}>
                Win Rate: <b>{corr.eWr}%</b> · Net: <b>{fm(corr.ePnl)}</b>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <b>{L('Check-in & Evaluasi Mindset', 'Check-in & Mindset Review')}</b>
          <p className="sm" style={{ margin: '6px 0 14px' }}>
            {L(
              'Catat kondisi mental Anda sebelum atau sesudah sesi trading untuk mencegah bias psikologis dan overtrading.',
              'Log your mental state before or after trading sessions to prevent psychological bias and overtrading.'
            )}
          </p>
          <button
            type="button"
            className="btn y"
            style={{ width: '100%', marginBottom: 8 }}
            onClick={() => setModalOpen(true)}
          >
            + {L('Isi Evaluasi Psikologi Harian', 'Log Daily Psychology Reflection')}
          </button>
          <button
            type="button"
            className="btn sec"
            style={{ width: '100%' }}
            onClick={() => navigate('/app/add')}
          >
            + {L('Catat Trade dengan Tag Emosi', 'Add Trade with Emotion Tag')}
          </button>
        </div>
      </div>

      <div className="card">
        <div className="row sp" style={{ marginBottom: 12 }}>
          <b>{L('Riwayat Refleksi Harian', 'Daily Reflection History')}</b>
          <span className="sm">
            {state.psy.length} {L('catatan tersimpan', 'logs recorded')}
          </span>
        </div>
        {state.psy.length ? (
          <div className="sc">
            <table>
              <thead>
                <tr>
                  <th>{L('Tanggal', 'Date')}</th>
                  <th>{L('Status Emosi', 'Emotion')}</th>
                  <th>{L('Skor Disiplin', 'Discipline')}</th>
                  <th>{L('Revenge Trading', 'Revenge')}</th>
                  <th>{L('Catatan Refleksi', 'Reflection Notes')}</th>
                </tr>
              </thead>
              <tbody>
                {state.psy.map((p) => (
                  <tr key={p.id}>
                    <td><b>{p.date}</b></td>
                    <td>
                      <span className={`pill ${p.emo === 'Disciplined' || p.emo === 'Calm' ? 'w' : 'l'}`}>
                        {p.emo}
                      </span>
                    </td>
                    <td>{p.score}/10</td>
                    <td>
                      {p.revenge ? (
                        <span className="pill l">{L('Ya', 'Yes')}</span>
                      ) : (
                        <span className="pill w">{L('Tidak', 'No')}</span>
                      )}
                    </td>
                    <td className="sm">{p.note || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="sm">
            {L(
              'Belum ada evaluasi psikologi tersimpan. Klik tombol di atas untuk mencatat refleksi pertama Anda.',
              'No psychology reflections logged yet. Click the button above to log your first check-in.'
            )}
          </p>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)}>
        <div className="row sp" style={{ marginBottom: 14 }}>
          <b style={{ fontSize: 17 }}>{L('Check-In Psikologi Trading', 'Trading Psychology Check-In')}</b>
          <button type="button" className="ib" onClick={() => setModalOpen(false)}>
            ✕
          </button>
        </div>
        <div className="f">
          <label>{L('Tanggal', 'Date')}</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="f">
          <label>{L('Kondisi Emosi Dominan', 'Dominant Emotion')}</label>
          <div className="chips">
            {EMOTIONS.map((em) => (
              <button
                key={em}
                type="button"
                className={`chip ${emo === em ? 'on' : ''}`}
                onClick={() => setEmo(em)}
              >
                {em}
              </button>
            ))}
          </div>
        </div>
        <div className="grid ge">
          <div className="f">
            <label>{L('Skor Disiplin Diri (1 - 10)', 'Discipline Score (1 - 10)')}</label>
            <input
              type="number"
              min={1}
              max={10}
              value={score}
              onChange={(e) => setScore(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
            />
          </div>
          <div className="f">
            <label>{L('Apakah Terjadi Revenge Trading?', 'Did Revenge Trading Occur?')}</label>
            <GlassSelect
              value={revenge ? '1' : '0'}
              options={[
                { value: '0', label: L('Tidak (Disiplin)', 'No (Disciplined)') },
                { value: '1', label: L('Ya (Emosi / Balas Dendam)', 'Yes (Emotional / Revenge)') },
              ]}
              onChange={(v) => setRevenge(v === '1')}
            />
          </div>
        </div>
        <div className="f">
          <label>{L('Refleksi & Pelajaran Hari Ini', 'Daily Reflection & Lessons')}</label>
          <textarea
            rows={3}
            value={note}
            placeholder={L(
              'Apa yang Anda pelajari hari ini? Apakah aturan trading plan dipatuhi?',
              'What did you learn today? Did you follow your trading plan?'
            )}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        <button type="button" className="btn y" style={{ width: '100%' }} onClick={handleSave}>
          {L('Simpan Refleksi Psikologi', 'Save Psychology Reflection')}
        </button>
      </Modal>
    </div>
  );
};
