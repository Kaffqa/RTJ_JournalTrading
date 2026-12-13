export function parseIndonesianWordsToNumber(text: string): number | null {
  if (!text) return null;
  const cleaned = text.toLowerCase().trim();
  const cleanDirect = cleaned.replace(',', '.');
  if (/^-?\d+(\.\d+)?$/.test(cleanDirect)) return parseFloat(cleanDirect);

  const wordMap: Record<string, number> = {
    nol: 0, kosong: 0, zero: 0,
    setengah: 0.5, separuh: 0.5, half: 0.5,
    satu: 1, se: 1, one: 1,
    dua: 2, two: 2,
    tiga: 3, three: 3,
    empat: 4, four: 4,
    lima: 5, five: 5,
    enam: 6, six: 6,
    tujuh: 7, seven: 7,
    delapan: 8, eight: 8,
    sembilan: 9, nine: 9,
    sepuluh: 10, ten: 10,
    sebelas: 11, eleven: 11,
    seratus: 100, seribu: 1000, sejuta: 1000000,
  };

  if (
    cleaned.includes('koma') ||
    cleaned.includes('titik') ||
    cleaned.includes('point') ||
    cleaned.includes('dot')
  ) {
    const parts = cleaned.split(/koma|titik|point|dot/);
    const whole = parseIndonesianWordsToNumber(parts[0].trim());
    let decStr = '';
    const decWords = (parts[1] || '').trim().split(/\s+/);
    for (const w of decWords) {
      if (/^\d+$/.test(w)) {
        decStr += w;
      } else if (wordMap[w] !== undefined && wordMap[w] < 10) {
        decStr += wordMap[w];
      }
    }
    if (decStr) return parseFloat(`${whole || 0}.${decStr}`);
    return whole;
  }

  const words = cleaned.split(/\s+/);
  let total = 0;
  let current = 0;
  let matchedAny = false;

  for (const w of words) {
    if (/^\d+$/.test(w)) {
      current += parseInt(w, 10);
      matchedAny = true;
    } else if (wordMap[w] !== undefined) {
      matchedAny = true;
      const val = wordMap[w];
      if (val === 1000000) {
        total += (current === 0 ? 1 : current) * 1000000;
        current = 0;
      } else if (val === 100) {
        current += 100;
      } else {
        current += val;
      }
    } else if (w === 'belas') {
      current += 10;
      matchedAny = true;
    } else if (w === 'puluh') {
      const lastDigit = current % 10;
      current = current - lastDigit + lastDigit * 10;
      matchedAny = true;
    } else if (w === 'ratus') {
      const lastDigit = current % 10;
      current = current - lastDigit + lastDigit * 100;
      matchedAny = true;
    } else if (w === 'ribu') {
      total += (current === 0 ? 1 : current) * 1000;
      current = 0;
      matchedAny = true;
    } else if (w === 'juta') {
      total += (current === 0 ? 1 : current) * 1000000;
      current = 0;
      matchedAny = true;
    }
  }

  return matchedAny ? total + current : null;
}

export interface ParsedVoiceTrade {
  raw: string;
  dir: 'Buy' | 'Sell';
  sym: string;
  lot: string;
  entry: string;
  exit: string;
  sl: string;
  tp: string;
  pnl: string;
  rr: string;
  notes: string;
}

export function parseVoiceTradeTranscript(rawTranscript: string): ParsedVoiceTrade {
  const text = ` ${rawTranscript.toLowerCase().replace(/[,;:]/g, ' ')} `;
  const parsed: ParsedVoiceTrade = {
    raw: rawTranscript,
    dir: 'Buy',
    sym: 'XAUUSD',
    lot: '0.1',
    entry: '',
    exit: '',
    sl: '',
    tp: '',
    pnl: '',
    rr: '',
    notes: `Pencatatan suara: "${rawTranscript}"`,
  };

  if (/\b(sell|short|jual|turun|nge-sell)\b/.test(text)) parsed.dir = 'Sell';
  else if (/\b(buy|long|beli|naik|nge-buy)\b/.test(text)) parsed.dir = 'Buy';

  const symMap: { regex: RegExp; sym: string }[] = [
    { regex: /\b(gold|emas|xau|xauusd)\b/, sym: 'XAUUSD' },
    { regex: /\b(silver|perak|xagusd)\b/, sym: 'XAGUSD' },
    { regex: /\b(eurusd|euro)\b/, sym: 'EURUSD' },
    { regex: /\b(gbpusd|pound|gu)\b/, sym: 'GBPUSD' },
    { regex: /\b(gbpjpy|geppy|gj)\b/, sym: 'GBPJPY' },
    { regex: /\b(eurjpy|ej)\b/, sym: 'EURJPY' },
    { regex: /\b(usdjpy|uj)\b/, sym: 'USDJPY' },
    { regex: /\b(audusd|aussie|au)\b/, sym: 'AUDUSD' },
    { regex: /\b(usdcad|ucad)\b/, sym: 'USDCAD' },
    { regex: /\b(usdchf|uchf|swissy)\b/, sym: 'USDCHF' },
    { regex: /\b(nasdaq|nas100|ndx|us100|ustec|ustech)\b/, sym: 'NAS100' },
    { regex: /\b(de40|ger40|dax40|dax)\b/, sym: 'DE40' },
    { regex: /\b(spx500|sp500|us500|spx)\b/, sym: 'SPX500' },
    { regex: /\b(us30|dow\s*jones|dj30)\b/, sym: 'US30' },
    { regex: /\b(bitcoin|btc|btcusd|btcusdt)\b/, sym: 'BTCUSDT' },
    { regex: /\b(eth|ethereum|ethusd|ethusdt)\b/, sym: 'ETHUSDT' },
    { regex: /\b(sol|solana|solusd|solusdt)\b/, sym: 'SOLUSDT' },
    { regex: /\b(xrp|ripple|xrpusd|xrpusdt)\b/, sym: 'XRPUSDT' },
    { regex: /\b(oil|crude|minyak|wti)\b/, sym: 'USOIL' },
  ];
  for (const s of symMap) {
    if (s.regex.test(text)) {
      parsed.sym = s.sym;
      break;
    }
  }

  const lotBeforeM = text.match(
    /(?:^|\s)((?:\d+(?:[.,]\d+)?|(?:nol|kosong|setengah|separuh|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|koma|titik|point|dot|\s)+?))\s+lot\b/i
  );
  const lotAfterM = text.match(
    /\b(?:lot|ukuran|size|volume)\s+([a-z0-9\s.,]+?)(?=\s+(?:entry|open|di|harga|tp|sl|take|stop|exit|pnl|profit|untung|cuan|loss|rugi|minus|rr|rasio)|$)/i
  );
  if (lotBeforeM) {
    const p = parseIndonesianWordsToNumber(lotBeforeM[1].trim());
    if (p !== null) parsed.lot = String(p);
  } else if (lotAfterM) {
    const p = parseIndonesianWordsToNumber(lotAfterM[1].trim());
    if (p !== null) parsed.lot = String(p);
  }

  const entryM = text.match(
    /(?:entry|open|masuk\s+di|di\s+harga|pada\s+harga|harga\s+masuk|\bdi\b)\s+([a-z0-9\s.,]+?)(?=\s+(?:tp|take\s*profit|sl|stop\s*loss|exit|pnl|profit|untung|cuan|loss|rugi|minus|lot|rr|rasio)|$)/i
  );
  if (entryM) {
    const p = parseIndonesianWordsToNumber(entryM[1].trim());
    if (p !== null) parsed.entry = String(p);
  }

  const tpM = text.match(
    /(?:tp|take\s*profit|target\s*profit|target)\s+([a-z0-9\s.,]+?)(?=\s+(?:sl|stop\s*loss|entry|exit|pnl|profit|untung|cuan|loss|rugi|minus|lot|rr|rasio)|$)/i
  );
  if (tpM) {
    const p = parseIndonesianWordsToNumber(tpM[1].trim());
    if (p !== null) parsed.tp = String(p);
  }

  const slM = text.match(
    /(?:sl|stop\s*loss|cut\s*loss)\s+([a-z0-9\s.,]+?)(?=\s+(?:tp|take\s*profit|entry|exit|pnl|profit|untung|cuan|loss|rugi|minus|lot|rr|rasio)|$)/i
  );
  if (slM) {
    const p = parseIndonesianWordsToNumber(slM[1].trim());
    if (p !== null) parsed.sl = String(p);
  }

  const exitM = text.match(
    /(?:exit|keluar\s+di|close\s+di|tutup\s+di)\s+([a-z0-9\s.,]+?)(?=\s+(?:tp|sl|entry|pnl|profit|untung|cuan|loss|rugi|minus|lot|rr|rasio)|$)/i
  );
  if (exitM) {
    const p = parseIndonesianWordsToNumber(exitM[1].trim());
    if (p !== null) parsed.exit = String(p);
  }

  const pnlM = text.match(
    /(?:(?<!stop\s)(?<!cut\s)\b(pnl|profit|untung|cuan|loss|rugi|minus))\s+(minus\s+|-\s*)?([a-z0-9\s.,]+?)(?=\s+(?:dollar|dolar|usd|tp|sl|entry|exit|lot|rr|rasio)|$)/i
  );
  if (pnlM) {
    const keyword = (pnlM[1] || '').toLowerCase();
    const explicitMinus = Boolean(pnlM[2]);
    const p = parseIndonesianWordsToNumber((pnlM[3] || '').trim());
    if (p !== null) {
      const isLoss =
        explicitMinus ||
        p < 0 ||
        keyword === 'loss' ||
        keyword === 'rugi' ||
        keyword === 'minus';
      parsed.pnl = isLoss ? String(-Math.abs(p)) : String(Math.abs(p));
    }
  }

  const rrM = text.match(/(?:rr|risk\s*reward|rasio)\s+([a-z0-9\s.,]+?)(?=\s+|$)/i);
  if (rrM) {
    const p = parseIndonesianWordsToNumber(rrM[1].trim());
    if (p !== null) parsed.rr = String(p);
  }

  return parsed;
}
