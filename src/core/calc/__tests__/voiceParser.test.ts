import { describe, expect, it } from 'vitest';
import {
  parseIndonesianWordsToNumber,
  parseVoiceTradeTranscript,
} from '../voiceParser';

describe('voiceParser — Indonesian number & trade transcript parsing', () => {
  it('parses Indonesian spoken whole numbers and decimals', () => {
    expect(parseIndonesianWordsToNumber('dua ribu tujuh ratus lima puluh')).toBe(2750);
    expect(parseIndonesianWordsToNumber('seratus lima puluh')).toBe(150);
    expect(parseIndonesianWordsToNumber('nol koma nol lima')).toBe(0.05);
    expect(parseIndonesianWordsToNumber('0,25')).toBe(0.25);
    expect(parseIndonesianWordsToNumber('setengah')).toBe(0.5);
  });

  it('does NOT turn profit into negative when transcript contains "stop loss"', () => {
    const res = parseVoiceTradeTranscript(
      'Buy emas 0.1 lot di 2750 stop loss 2740 tp 2780 profit 150 dollar'
    );
    expect(res.dir).toBe('Buy');
    expect(res.sym).toBe('XAUUSD');
    expect(res.lot).toBe('0.1');
    expect(res.entry).toBe('2750');
    expect(res.sl).toBe('2740');
    expect(res.tp).toBe('2780');
    expect(res.pnl).toBe('150');
  });

  it('detects negative PnL accurately when keyword is rugi, loss, or pnl minus', () => {
    const res1 = parseVoiceTradeTranscript('Sell nasdaq 0.5 lot rugi 80 dollar');
    expect(res1.dir).toBe('Sell');
    expect(res1.sym).toBe('NAS100');
    expect(res1.lot).toBe('0.5');
    expect(res1.pnl).toBe('-80');

    const res2 = parseVoiceTradeTranscript('Buy euro lot 0.2 pnl minus 45 usd');
    expect(res2.sym).toBe('EURUSD');
    expect(res2.pnl).toBe('-45');

    const res3 = parseVoiceTradeTranscript('Short bitcoin 0.05 lot loss 120 dolar');
    expect(res3.dir).toBe('Sell');
    expect(res3.sym).toBe('BTCUSDT');
    expect(res3.pnl).toBe('-120');
  });

  it('recognizes newly added index, forex, and crypto symbols', () => {
    expect(parseVoiceTradeTranscript('Buy de40 1 lot profit 90').sym).toBe('DE40');
    expect(parseVoiceTradeTranscript('Sell dax 0.5 lot rugi 30').sym).toBe('DE40');
    expect(parseVoiceTradeTranscript('Buy sp500 1 lot cuan 60').sym).toBe('SPX500');
    expect(parseVoiceTradeTranscript('Buy ustec 0.2 lot profit 110').sym).toBe('NAS100');
    expect(parseVoiceTradeTranscript('Sell solana 2 lot profit 45').sym).toBe('SOLUSDT');
    expect(parseVoiceTradeTranscript('Buy audusd 0.3 lot profit 25').sym).toBe('AUDUSD');
    expect(parseVoiceTradeTranscript('Sell usdcad 0.1 lot rugi 15').sym).toBe('USDCAD');
    expect(parseVoiceTradeTranscript('Buy usdchf 0.2 lot untung 35').sym).toBe('USDCHF');
  });

  it('parses spoken Indonesian default dictation example cleanly', () => {
    const res = parseVoiceTradeTranscript(
      'Buy emas satu lot di dua ribu tujuh ratus lima puluh tp dua ribu delapan ratus sl dua ribu tujuh ratus empat puluh profit seratus lima puluh dollar'
    );
    expect(res.dir).toBe('Buy');
    expect(res.sym).toBe('XAUUSD');
    expect(res.lot).toBe('1');
    expect(res.entry).toBe('2750');
    expect(res.tp).toBe('2800');
    expect(res.sl).toBe('2740');
    expect(res.pnl).toBe('150');
  });
});
