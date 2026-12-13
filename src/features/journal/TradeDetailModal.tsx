import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { formatMoneySigned, formatTradeDate } from '@/core/calc/tradingMath';
import { useAppState } from '@/core/state/AppStateContext';
import type { Trade } from '@/core/types/journal';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { SymbolBadge } from '@/shared/symbols/SymbolBadge';
import { Modal } from '@/shared/ui/Modal';
import { useToast } from '@/shared/ui/ToastContext';

export const TradeDetailModal: React.FC<{
  trade: Trade | null;
  onClose: () => void;
}> = ({ trade, onClose }) => {
  const { state, deleteTrade } = useAppState();
  const { L } = useTranslation();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!trade) return null;

  const imgs = trade.imgs?.length ? trade.imgs : trade.shot ? [trade.shot] : [];
  const f = trade.f || {};
  const extraTags = [
    f.pb,
    ...(f.lq || []),
    f.gr ? `Grade ${f.gr}` : null,
    f.plan ? `Plan: ${f.plan}` : null,
    f.tt,
    f.ac,
  ].filter(Boolean) as string[];

  return (
    <>
      <Modal open={trade !== null && !lightboxSrc && !confirmDelete} onClose={onClose}>
        <div className="row sp">
          <span className="slr" style={{ gap: 10 }}>
            <SymbolBadge symbol={trade.sym} />
            <b style={{ fontSize: 18 }}>
              {trade.sym} · {trade.dir}
            </b>
          </span>
          <button type="button" className="ib" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className={`big ${trade.pnl >= 0 ? 'gn' : 'rd'}`}>
          {formatMoneySigned(trade.pnl, state.cur)}
        </div>

        <div className="grid ge" style={{ margin: '16px 0' }}>
          {[
            ['Date', formatTradeDate(trade.date, state.settings.df)],
            ['Strategy', trade.strat],
            ['Entry', trade.entry],
            ['Exit', trade.exit],
            ['Stop Loss', trade.sl],
            ['Take Profit', trade.tp],
            ['RR', trade.rr],
            ['Lot Size', trade.lot],
            ['Session', trade.sess],
            ['Emotion', trade.emo],
          ].map(([k, v]) => (
            <div key={String(k)}>
              <div className="lab">{k}</div>
              <div>{String(v)}</div>
            </div>
          ))}
        </div>

        {(trade.conf.length > 0 || extraTags.length > 0) && (
          <div className="tags" style={{ margin: '0 0 14px' }}>
            {trade.conf.map((c, idx) => (
              <span key={`c_${idx}`} className="tag sug">
                {c}
              </span>
            ))}
            {extraTags.map((c, idx) => (
              <span key={`e_${idx}`} className="tag sug">
                {c}
              </span>
            ))}
          </div>
        )}

        {trade.note && <p className="sm">{trade.note}</p>}

        {imgs.length > 0 ? (
          <>
            <img
              src={imgs[0]}
              alt=""
              style={{
                width: '100%',
                borderRadius: 12,
                cursor: 'zoom-in',
                marginBottom: 10,
              }}
              onClick={() => setLightboxSrc(imgs[0])}
            />
            {imgs.length > 1 && (
              <div className="thm" style={{ margin: '0 0 14px' }}>
                {imgs.slice(1).map((src, i) => (
                  <img key={i} src={src} alt="" onClick={() => setLightboxSrc(src)} />
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="card sm" style={{ textAlign: 'center', marginBottom: 14 }}>
            {L('Tanpa screenshot', 'No screenshot')}
          </div>
        )}

        <div className="row">
          <button
            type="button"
            className="btn"
            onClick={() => {
              onClose();
              navigate(`/app/certificate?tradeId=${trade.id}`);
            }}
          >
            {L('Cetak Sertifikat', 'Print Certificate')}
          </button>
          <button
            type="button"
            className="btn sec"
            onClick={() => {
              onClose();
              const qs = new URLSearchParams({
                draftSym: trade.sym,
                draftDir: trade.dir,
                draftPnl: String(trade.pnl),
                draftDate: trade.date,
                draftStrat: trade.strat || '',
              });
              navigate(`/app/notes?${qs.toString()}`);
            }}
          >
            {L('Review di Notes', 'Review in Notes')}
          </button>
          <button
            type="button"
            className="btn sec"
            onClick={() => {
              onClose();
              navigate(`/app/calendar?date=${trade.date}`);
            }}
          >
            {L('Cek News', 'Check News')}
          </button>
          <button
            type="button"
            className="btn sec"
            onClick={() => {
              onClose();
              navigate(`/app/add?edit=${trade.id}`);
            }}
          >
            Edit
          </button>
          <button type="button" className="btn dg" onClick={() => setConfirmDelete(true)}>
            {L('Hapus', 'Delete')}
          </button>
        </div>
      </Modal>

      <Modal open={lightboxSrc !== null} onClose={() => setLightboxSrc(null)} size="wide">
        {lightboxSrc && (
          <div>
            <div className="row sp" style={{ marginBottom: 12 }}>
              <b>
                {trade.sym} · {formatTradeDate(trade.date, state.settings.df)}
              </b>
              <button type="button" className="ib" onClick={() => setLightboxSrc(null)}>
                ✕
              </button>
            </div>
            <img src={lightboxSrc} alt="" style={{ width: '100%', borderRadius: 12, display: 'block' }} />
          </div>
        )}
      </Modal>

      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)}>
        <div className="row" style={{ marginBottom: 10, gap: 8 }}>
          <AlertTriangle size={18} className="rd" />
          <b style={{ fontSize: 17 }}>
            {L('Hapus catatan transaksi?', 'Delete this trade record?')}
          </b>
        </div>
        <p className="sm" style={{ margin: '0 0 16px' }}>
          {trade.sym} · {formatTradeDate(trade.date, state.settings.df)} ·{' '}
          <b className={trade.pnl >= 0 ? 'gn' : 'rd'}>
            {formatMoneySigned(trade.pnl, state.cur)}
          </b>
          <br />
          {L(
            'Data yang dihapus tidak bisa dikembalikan. Yakin ingin melanjutkan?',
            'Deleted data cannot be restored. Are you sure you want to continue?'
          )}
        </p>
        <div className="row">
          <button type="button" className="btn sec" onClick={() => setConfirmDelete(false)}>
            {L('Batal', 'Cancel')}
          </button>
          <button
            type="button"
            className="btn dg"
            onClick={() => {
              deleteTrade(trade.id);
              setConfirmDelete(false);
              onClose();
              toast(L('Trade dihapus', 'Trade deleted'));
            }}
          >
            OK
          </button>
        </div>
      </Modal>
    </>
  );
};
