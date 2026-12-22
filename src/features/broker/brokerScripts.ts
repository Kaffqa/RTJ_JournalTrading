export interface ScriptTemplateInput {
  webhookUrl: string;
  token: string;
  accountName: string;
}

export function buildMt5EaSource({
  webhookUrl,
  token,
  accountName,
}: ScriptTemplateInput): string {
  const safeAcc = accountName.replace(/"/g, "'");
  return `//+------------------------------------------------------------------+
//|                                            RTJ_AutoSync_MT5.mq5  |
//|                        Road To Journal — Free Real-Time Sync EA  |
//+------------------------------------------------------------------+
#property copyright "Road To Journal"
#property version   "1.10"
#property strict

input string InpWebhookUrl      = "${webhookUrl}";
input string InpSyncToken       = "${token}";
input string InpAccountLbl      = "${safeAcc}";
input int    InpSyncHistoryDays = 90; // Jumlah hari history ke belakang (0 = semua)

const int RTJ_BATCH_SIZE = 50;

string EscapeJsonString(string value)
{
   StringReplace(value, "\\\\", "\\\\\\\\");
   StringReplace(value, "\\"", "\\\\\\"");
   StringReplace(value, "\\r", " ");
   StringReplace(value, "\\n", " ");
   return value;
}

bool SendTradeBatch(string itemsJson, int count, string contextLabel)
{
   if(count <= 0 || StringLen(itemsJson) == 0) return true;

   string json = StringFormat(
      "{\\"token\\":\\"%s\\",\\"trades\\":[%s]}",
      EscapeJsonString(InpSyncToken),
      itemsJson
   );

   char postData[];
   char response[];
   string responseHeaders;
   StringToCharArray(json, postData, 0, StringLen(json));
   string headers = "Content-Type: application/json\\r\\nX-RTJ-Token: " + InpSyncToken + "\\r\\n";

   int status = WebRequest("POST", InpWebhookUrl, headers, 12000, postData, response, responseHeaders);
   if(status == 200)
   {
      Print("RTJ AutoSync MT5 ", contextLabel, " (", count, " trade) -> ", CharArrayToString(response));
      return true;
   }

   Print("RTJ AutoSync MT5 ", contextLabel, " WebRequest error HTTP ", status, " (err=", GetLastError(), ")");
   return false;
}

string BuildDealTradeJson(ulong dealTicket)
{
   if(!HistoryDealSelect(dealTicket)) return "";

   long dealEntry = HistoryDealGetInteger(dealTicket, DEAL_ENTRY);
   if(dealEntry != DEAL_ENTRY_OUT && dealEntry != DEAL_ENTRY_OUT_BY) return "";

   string sym = HistoryDealGetString(dealTicket, DEAL_SYMBOL);
   if(StringLen(sym) == 0) return "";

   long dealType = HistoryDealGetInteger(dealTicket, DEAL_TYPE);
   // Closing deal type is opposite of opening position direction
   string dir = (dealType == DEAL_TYPE_SELL) ? "Buy" : "Sell";
   double exitPrice = HistoryDealGetDouble(dealTicket, DEAL_PRICE);
   double entryPrice = exitPrice;
   double slPrice = HistoryDealGetDouble(dealTicket, DEAL_SL);
   double tpPrice = HistoryDealGetDouble(dealTicket, DEAL_TP);
   double volume = HistoryDealGetDouble(dealTicket, DEAL_VOLUME);
   double profit = HistoryDealGetDouble(dealTicket, DEAL_PROFIT)
                 + HistoryDealGetDouble(dealTicket, DEAL_SWAP)
                 + HistoryDealGetDouble(dealTicket, DEAL_COMMISSION);
   datetime closeTime = (datetime)HistoryDealGetInteger(dealTicket, DEAL_TIME);
   long posId = HistoryDealGetInteger(dealTicket, DEAL_POSITION_ID);

   // Note: HistorySelectByPosition replaces the selected history cache in MQL5
   if(posId > 0 && HistorySelectByPosition(posId))
   {
      int dealsTotal = HistoryDealsTotal();
      for(int i = 0; i < dealsTotal; i++)
      {
         ulong dTicket = HistoryDealGetTicket(i);
         if(dTicket == 0) continue;
         if(HistoryDealGetInteger(dTicket, DEAL_ENTRY) == DEAL_ENTRY_IN)
         {
            double openP = HistoryDealGetDouble(dTicket, DEAL_PRICE);
            if(openP > 0) entryPrice = openP;
            if(slPrice <= 0) slPrice = HistoryDealGetDouble(dTicket, DEAL_SL);
            if(tpPrice <= 0) tpPrice = HistoryDealGetDouble(dTicket, DEAL_TP);
            break;
         }
      }
   }

   string dateStr = TimeToString(closeTime, TIME_DATE);
   StringReplace(dateStr, ".", "-");

   return StringFormat(
      "{\\"ticket\\":\\"mt5-%I64u\\",\\"sym\\":\\"%s\\",\\"dir\\":\\"%s\\",\\"date\\":\\"%s\\",\\"entry\\":%.5f,\\"exit\\":%.5f,\\"sl\\":%.5f,\\"tp\\":%.5f,\\"pnl\\":%.2f,\\"lot\\":%.2f,\\"note\\":\\"Auto-sync MT5 EA\\"}",
      dealTicket, EscapeJsonString(sym), dir, dateStr, entryPrice, exitPrice, slPrice, tpPrice, profit, volume
   );
}

void BackfillHistory()
{
   datetime now = TimeCurrent();
   datetime fromTime = (InpSyncHistoryDays > 0)
      ? (now - (datetime)((long)InpSyncHistoryDays * 86400))
      : 0;

   if(!HistorySelect(fromTime, now))
   {
      Print("RTJ AutoSync MT5 backfill gagal memanggil HistorySelect (err=", GetLastError(), ")");
      return;
   }

   int total = HistoryDealsTotal();
   ulong closingDeals[];
   int closingCount = 0;
   ArrayResize(closingDeals, total);

   // Collect all closing deal tickets before calling HistorySelectByPosition
   for(int i = 0; i < total; i++)
   {
      ulong dealTicket = HistoryDealGetTicket(i);
      if(dealTicket == 0) continue;
      long dealEntry = HistoryDealGetInteger(dealTicket, DEAL_ENTRY);
      if(dealEntry != DEAL_ENTRY_OUT && dealEntry != DEAL_ENTRY_OUT_BY) continue;
      string sym = HistoryDealGetString(dealTicket, DEAL_SYMBOL);
      if(StringLen(sym) == 0) continue;

      closingDeals[closingCount] = dealTicket;
      closingCount++;
   }

   if(closingCount == 0)
   {
      Print("RTJ AutoSync MT5 backfill: tidak ada closing deal pada rentang ", InpSyncHistoryDays, " hari.");
      return;
   }

   Print("RTJ AutoSync MT5 backfill dimulai: ", closingCount, " closing deal ditemukan (rentang=", InpSyncHistoryDays, " hari, 0=semua).");

   string batchItems = "";
   int batchCount = 0;
   int batchesSent = 0;
   int processed = 0;

   for(int i = 0; i < closingCount; i++)
   {
      string itemJson = BuildDealTradeJson(closingDeals[i]);
      if(StringLen(itemJson) == 0) continue;

      if(batchCount > 0) batchItems += ",";
      batchItems += itemJson;
      batchCount++;
      processed++;

      if(batchCount >= RTJ_BATCH_SIZE)
      {
         batchesSent++;
         SendTradeBatch(batchItems, batchCount, "backfill batch #" + IntegerToString(batchesSent));
         batchItems = "";
         batchCount = 0;
         // Keep safely under 60 req/min rate limit
         Sleep((batchesSent % 45 == 0) ? 1200 : 150);
      }
   }

   if(batchCount > 0)
   {
      batchesSent++;
      SendTradeBatch(batchItems, batchCount, "backfill batch #" + IntegerToString(batchesSent));
   }

   Print("RTJ AutoSync MT5 backfill selesai: ", processed, " deal diproses dalam ", batchesSent, " batch.");
}

int OnInit()
{
   Print("RTJ AutoSync MT5 v1.10 initialized for account: ", InpAccountLbl);
   Print("Pastikan URL berikut ada di Tools -> Options -> Expert Advisors -> Allow WebRequest:");
   Print(InpWebhookUrl);
   BackfillHistory();
   return(INIT_SUCCEEDED);
}

void OnTradeTransaction(const MqlTradeTransaction& trans,
                        const MqlTradeRequest& request,
                        const MqlTradeResult& result)
{
   if(trans.type != TRADE_TRANSACTION_DEAL_ADD) return;
   ulong dealTicket = trans.deal;
   string itemJson = BuildDealTradeJson(dealTicket);
   if(StringLen(itemJson) == 0) return;

   SendTradeBatch(itemJson, 1, "deal #" + StringFormat("%I64u", dealTicket));
}
`;
}

export function buildMt4EaSource({
  webhookUrl,
  token,
  accountName,
}: ScriptTemplateInput): string {
  const safeAcc = accountName.replace(/"/g, "'");
  return `//+------------------------------------------------------------------+
//|                                            RTJ_AutoSync_MT4.mq4  |
//|                        Road To Journal — Free Real-Time Sync EA  |
//+------------------------------------------------------------------+
#property copyright "Road To Journal"
#property version   "1.10"
#property strict

input string InpWebhookUrl      = "${webhookUrl}";
input string InpSyncToken       = "${token}";
input string InpAccountLbl      = "${safeAcc}";
input int    InpSyncHistoryDays = 90; // Jumlah hari history ke belakang (0 = semua)

const int RTJ_BATCH_SIZE = 50;
int gLastHistoryTotal = 0;

string EscapeJsonString(string value)
{
   StringReplace(value, "\\\\", "\\\\\\\\");
   StringReplace(value, "\\"", "\\\\\\"");
   StringReplace(value, "\\r", " ");
   StringReplace(value, "\\n", " ");
   return value;
}

bool SendTradeBatch(string itemsJson, int count, string contextLabel)
{
   if(count <= 0 || StringLen(itemsJson) == 0) return true;

   string json = StringFormat(
      "{\\"token\\":\\"%s\\",\\"trades\\":[%s]}",
      EscapeJsonString(InpSyncToken),
      itemsJson
   );

   char postData[];
   char response[];
   string responseHeaders;
   StringToCharArray(json, postData, 0, StringLen(json));
   string headers = "Content-Type: application/json\\r\\nX-RTJ-Token: " + InpSyncToken + "\\r\\n";

   int status = WebRequest("POST", InpWebhookUrl, headers, 12000, postData, response, responseHeaders);
   if(status == 200)
   {
      Print("RTJ AutoSync MT4 ", contextLabel, " (", count, " trade) HTTP 200");
      return true;
   }

   Print("RTJ AutoSync MT4 ", contextLabel, " HTTP ", status, " (err=", GetLastError(), ")");
   return false;
}

string BuildOrderTradeJson()
{
   string dir = (OrderType() == OP_BUY) ? "Buy" : "Sell";
   string dateStr = TimeToString(OrderCloseTime(), TIME_DATE);
   StringReplace(dateStr, ".", "-");
   double netPnl = OrderProfit() + OrderSwap() + OrderCommission();

   return StringFormat(
      "{\\"ticket\\":\\"mt4-%d\\",\\"sym\\":\\"%s\\",\\"dir\\":\\"%s\\",\\"date\\":\\"%s\\",\\"entry\\":%.5f,\\"exit\\":%.5f,\\"sl\\":%.5f,\\"tp\\":%.5f,\\"pnl\\":%.2f,\\"lot\\":%.2f,\\"note\\":\\"Auto-sync MT4 EA\\"}",
      OrderTicket(), EscapeJsonString(OrderSymbol()), dir, dateStr,
      OrderOpenPrice(), OrderClosePrice(), OrderStopLoss(), OrderTakeProfit(),
      netPnl, OrderLots()
   );
}

void BackfillHistory()
{
   int total = OrdersHistoryTotal();
   datetime cutoff = (InpSyncHistoryDays > 0)
      ? (TimeCurrent() - (datetime)((long)InpSyncHistoryDays * 86400))
      : 0;

   Print("RTJ AutoSync MT4 backfill dimulai (total history terlihat: ", total, ").");
   Print("Catatan: MT4 hanya membaca trade sesuai filter tab Account History (pilih All History untuk semua riwayat).");

   string batchItems = "";
   int batchCount = 0;
   int batchesSent = 0;
   int processed = 0;

   for(int i = 0; i < total; i++)
   {
      if(!OrderSelect(i, SELECT_BY_POS, MODE_HISTORY)) continue;
      int type = OrderType();
      if(type != OP_BUY && type != OP_SELL) continue;
      if(cutoff > 0 && OrderCloseTime() < cutoff) continue;

      if(batchCount > 0) batchItems += ",";
      batchItems += BuildOrderTradeJson();
      batchCount++;
      processed++;

      if(batchCount >= RTJ_BATCH_SIZE)
      {
         batchesSent++;
         SendTradeBatch(batchItems, batchCount, "backfill batch #" + IntegerToString(batchesSent));
         batchItems = "";
         batchCount = 0;
         Sleep((batchesSent % 45 == 0) ? 1200 : 150);
      }
   }

   if(batchCount > 0)
   {
      batchesSent++;
      SendTradeBatch(batchItems, batchCount, "backfill batch #" + IntegerToString(batchesSent));
   }

   Print("RTJ AutoSync MT4 backfill selesai: ", processed, " trade diproses dalam ", batchesSent, " batch.");
}

int OnInit()
{
   Print("RTJ AutoSync MT4 v1.10 active for: ", InpAccountLbl);
   BackfillHistory();
   gLastHistoryTotal = OrdersHistoryTotal();
   EventSetTimer(5);
   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason) { EventKillTimer(); }

void OnTimer()
{
   int total = OrdersHistoryTotal();
   if(total <= gLastHistoryTotal) return;

   string batchItems = "";
   int batchCount = 0;
   int batchesSent = 0;

   for(int i = gLastHistoryTotal; i < total; i++)
   {
      if(!OrderSelect(i, SELECT_BY_POS, MODE_HISTORY)) continue;
      int type = OrderType();
      if(type != OP_BUY && type != OP_SELL) continue;

      if(batchCount > 0) batchItems += ",";
      batchItems += BuildOrderTradeJson();
      batchCount++;

      if(batchCount >= RTJ_BATCH_SIZE)
      {
         batchesSent++;
         SendTradeBatch(batchItems, batchCount, "live batch #" + IntegerToString(batchesSent));
         batchItems = "";
         batchCount = 0;
         Sleep(150);
      }
   }

   if(batchCount > 0)
   {
      batchesSent++;
      SendTradeBatch(batchItems, batchCount, "live batch #" + IntegerToString(batchesSent));
   }

   gLastHistoryTotal = total;
}
`;
}

export function buildCTraderCbotSource({
  webhookUrl,
  token,
  accountName,
}: ScriptTemplateInput): string {
  const safeAcc = accountName.replace(/"/g, "'");
  return `using System;
using System.Collections.Generic;
using System.Globalization;
using System.Net.Http;
using System.Text;
using System.Threading.Tasks;
using cAlgo.API;

namespace cAlgo.Robots
{
    [Robot(AccessRights = AccessRights.FullAccess)]
    public class RTJ_AutoSync_cTrader : Robot
    {
        private const int BatchSize = 50;

        [Parameter("Webhook URL", DefaultValue = "${webhookUrl}")]
        public string WebhookUrl { get; set; }

        [Parameter("RTJ Sync Token", DefaultValue = "${token}")]
        public string SyncToken { get; set; }

        [Parameter("Sync History Days (0 = All)", DefaultValue = 90, MinValue = 0)]
        public int SyncHistoryDays { get; set; }

        private static readonly HttpClient Client = new HttpClient();

        private static string EscapeJson(string value)
        {
            if (string.IsNullOrEmpty(value)) return string.Empty;
            return value
                .Replace("\\\\", "\\\\\\\\")
                .Replace("\\"", "\\\\\\"")
                .Replace("\\r", " ")
                .Replace("\\n", " ");
        }

        private async Task SendBatchAsync(List<string> items, string contextLabel)
        {
            if (items == null || items.Count == 0) return;

            string json = string.Format(
                CultureInfo.InvariantCulture,
                "{{\\"token\\":\\"{0}\\",\\"trades\\":[{1}]}}",
                EscapeJson(SyncToken),
                string.Join(",", items)
            );

            try
            {
                using var req = new HttpRequestMessage(HttpMethod.Post, WebhookUrl);
                req.Headers.Add("X-RTJ-Token", SyncToken);
                req.Content = new StringContent(json, Encoding.UTF8, "application/json");
                var res = await Client.SendAsync(req);
                Print("RTJ AutoSync cTrader {0} ({1} trade) HTTP {2}", contextLabel, items.Count, (int)res.StatusCode);
            }
            catch (Exception ex)
            {
                Print("RTJ AutoSync cTrader {0} error: {1}", contextLabel, ex.Message);
            }
        }

        private async void BackfillHistoryAsync()
        {
            DateTime cutoff = SyncHistoryDays > 0
                ? Server.Time.AddDays(-SyncHistoryDays)
                : DateTime.MinValue;

            var batch = new List<string>(BatchSize);
            int batchesSent = 0;
            int processed = 0;

            foreach (var h in History)
            {
                if (cutoff > DateTime.MinValue && h.ClosingTime < cutoff) continue;

                string dir = h.TradeType == TradeType.Buy ? "Buy" : "Sell";
                string dateStr = h.ClosingTime.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
                var symObj = Symbols.GetSymbol(h.SymbolName);
                double lot = symObj != null ? symObj.VolumeInUnitsToQuantity(h.VolumeInUnits) : h.Quantity;

                string item = string.Format(
                    CultureInfo.InvariantCulture,
                    "{{\\"ticket\\":\\"ctrader-{0}\\",\\"sym\\":\\"{1}\\",\\"dir\\":\\"{2}\\",\\"date\\":\\"{3}\\",\\"entry\\":{4:F5},\\"exit\\":{5:F5},\\"pnl\\":{6:F2},\\"lot\\":{7:F2},\\"note\\":\\"Auto-sync cTrader cBot\\"}}",
                    h.PositionId, EscapeJson(h.SymbolName), dir, dateStr, h.EntryPrice, h.ClosingPrice, h.NetProfit, lot
                );

                batch.Add(item);
                processed++;

                if (batch.Count >= BatchSize)
                {
                    batchesSent++;
                    await SendBatchAsync(batch, "backfill batch #" + batchesSent);
                    batch.Clear();
                    await Task.Delay(batchesSent % 45 == 0 ? 1200 : 150);
                }
            }

            if (batch.Count > 0)
            {
                batchesSent++;
                await SendBatchAsync(batch, "backfill batch #" + batchesSent);
            }

            Print("RTJ AutoSync cTrader backfill selesai: {0} trade diproses dalam {1} batch.", processed, batchesSent);
        }

        protected override void OnStart()
        {
            Print("RTJ AutoSync cTrader active for account: ${safeAcc}");
            Positions.Closed += OnPositionClosed;
            BackfillHistoryAsync();
        }

        private async void OnPositionClosed(PositionClosedEventArgs args)
        {
            var p = args.Position;
            string dir = p.TradeType == TradeType.Buy ? "Buy" : "Sell";
            string dateStr = Server.Time.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            var symObj = Symbols.GetSymbol(p.SymbolName);
            double exitPrice = p.TradeType == TradeType.Buy
                ? (symObj != null ? symObj.Bid : Symbol.Bid)
                : (symObj != null ? symObj.Ask : Symbol.Ask);
            double lot = symObj != null ? symObj.VolumeInUnitsToQuantity(p.VolumeInUnits) : p.Quantity;

            string item = string.Format(
                CultureInfo.InvariantCulture,
                "{{\\"ticket\\":\\"ctrader-{0}\\",\\"sym\\":\\"{1}\\",\\"dir\\":\\"{2}\\",\\"date\\":\\"{3}\\",\\"entry\\":{4:F5},\\"exit\\":{5:F5},\\"pnl\\":{6:F2},\\"lot\\":{7:F2},\\"note\\":\\"Auto-sync cTrader cBot\\"}}",
                p.Id, EscapeJson(p.SymbolName), dir, dateStr, p.EntryPrice, exitPrice, p.NetProfit, lot
            );

            await SendBatchAsync(new List<string> { item }, "position #" + p.Id);
        }
    }
}
`;
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
