import { describe, expect, it } from 'vitest';
import {
  buildCTraderCbotSource,
  buildMt4EaSource,
  buildMt5EaSource,
} from '../brokerScripts';

const SAMPLE_INPUT = {
  webhookUrl: 'https://expert-nightingale-337.convex.site/webhooks/broker-sync',
  token: 'rtj_tok_test_123',
  accountName: 'FTMO "Live" 10K',
};

describe('brokerScripts auto-backfill generators', () => {
  it('generates MT5 EA with history backfill, batching, and safe JSON escaping', () => {
    const src = buildMt5EaSource(SAMPLE_INPUT);
    expect(src).toContain(SAMPLE_INPUT.webhookUrl);
    expect(src).toContain(SAMPLE_INPUT.token);
    expect(src).toContain("FTMO 'Live' 10K");
    expect(src).toContain('input int    InpSyncHistoryDays = 90;');
    expect(src).toContain('const int RTJ_BATCH_SIZE = 50;');
    expect(src).toContain('BackfillHistory();');
    expect(src).toContain('HistorySelect(fromTime, now)');
    expect(src).toContain('closingDeals[closingCount] = dealTicket;');
    expect(src).toContain('\\"ticket\\":\\"mt5-%I64u\\"');
    expect(src).toContain('StringReplace(value, "\\\\", "\\\\\\\\");');
    expect(src).toContain('StringReplace(value, "\\"", "\\\\\\"");');
  });

  it('generates MT4 EA with history backfill, batching, and Account History note', () => {
    const src = buildMt4EaSource(SAMPLE_INPUT);
    expect(src).toContain(SAMPLE_INPUT.webhookUrl);
    expect(src).toContain(SAMPLE_INPUT.token);
    expect(src).toContain("FTMO 'Live' 10K");
    expect(src).toContain('input int    InpSyncHistoryDays = 90;');
    expect(src).toContain('const int RTJ_BATCH_SIZE = 50;');
    expect(src).toContain('BackfillHistory();');
    expect(src).toContain('gLastHistoryTotal = OrdersHistoryTotal();');
    expect(src).toContain('\\"ticket\\":\\"mt4-%d\\"');
    expect(src).toContain('All History');
  });

  it('generates cTrader cBot with history backfill, PositionId dedup key, and batching', () => {
    const src = buildCTraderCbotSource(SAMPLE_INPUT);
    expect(src).toContain(SAMPLE_INPUT.webhookUrl);
    expect(src).toContain(SAMPLE_INPUT.token);
    expect(src).toContain("FTMO 'Live' 10K");
    expect(src).toContain('private const int BatchSize = 50;');
    expect(src).toContain('DefaultValue = 90, MinValue = 0');
    expect(src).toContain('BackfillHistoryAsync();');
    expect(src).toContain('h.PositionId');
    expect(src).toContain('p.Id');
    expect(src).toContain('ctrader-{0}');
    expect(src).toContain('Symbols.GetSymbol(h.SymbolName)');
  });
});
