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
#property version   "1.00"
#property strict

input string InpWebhookUrl = "${webhookUrl}";
input string InpSyncToken  = "${token}";
input string InpAccountLbl = "${safeAcc}";

int OnInit()
{
   Print("RTJ AutoSync MT5 initialized for account: ", InpAccountLbl);
   Print("Pastikan URL berikut ada di Tools -> Options -> Expert Advisors -> Allow WebRequest:");
   Print(InpWebhookUrl);
   return(INIT_SUCCEEDED);
}

void OnTradeTransaction(const MqlTradeTransaction& trans,
                        const MqlTradeRequest& request,
                        const MqlTradeResult& result)
{
   if(trans.type != TRADE_TRANSACTION_DEAL_ADD) return;
   ulong dealTicket = trans.deal;
   if(!HistoryDealSelect(dealTicket)) return;

   long dealEntry = HistoryDealGetInteger(dealTicket, DEAL_ENTRY);
   if(dealEntry != DEAL_ENTRY_OUT && dealEntry != DEAL_ENTRY_OUT_BY) return;

   string sym = HistoryDealGetString(dealTicket, DEAL_SYMBOL);
   long dealType = HistoryDealGetInteger(dealTicket, DEAL_TYPE);
   // Closing deal type is opposite of opening position direction
   string dir = (dealType == DEAL_TYPE_SELL) ? "Buy" : "Sell";
   double exitPrice = HistoryDealGetDouble(dealTicket, DEAL_PRICE);
   double entryPrice = exitPrice;
   double slPrice = HistoryDealGetDouble(dealTicket, DEAL_SL);
   double tpPrice = HistoryDealGetDouble(dealTicket, DEAL_TP);
   long posId = HistoryDealGetInteger(dealTicket, DEAL_POSITION_ID);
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

   double volume = HistoryDealGetDouble(dealTicket, DEAL_VOLUME);
   double profit = HistoryDealGetDouble(dealTicket, DEAL_PROFIT)
                 + HistoryDealGetDouble(dealTicket, DEAL_SWAP)
                 + HistoryDealGetDouble(dealTicket, DEAL_COMMISSION);
   datetime closeTime = (datetime)HistoryDealGetInteger(dealTicket, DEAL_TIME);
   string dateStr = TimeToString(closeTime, TIME_DATE);
   StringReplace(dateStr, ".", "-");

   string json = StringFormat(
      "{\\"token\\":\\"%s\\",\\"trades\\":[{\\"ticket\\":\\"mt5-%I64u\\",\\"sym\\":\\"%s\\",\\"dir\\":\\"%s\\",\\"date\\":\\"%s\\",\\"entry\\":%.5f,\\"exit\\":%.5f,\\"sl\\":%.5f,\\"tp\\":%.5f,\\"pnl\\":%.2f,\\"lot\\":%.2f,\\"note\\":\\"Auto-sync MT5 EA\\"}]}",
      InpSyncToken, dealTicket, sym, dir, dateStr, entryPrice, exitPrice, slPrice, tpPrice, profit, volume
   );

   char postData[];
   char response[];
   string responseHeaders;
   StringToCharArray(json, postData, 0, StringLen(json));
   string headers = "Content-Type: application/json\\r\\nX-RTJ-Token: " + InpSyncToken + "\\r\\n";

   int status = WebRequest("POST", InpWebhookUrl, headers, 8000, postData, response, responseHeaders);
   if(status == 200)
      Print("RTJ AutoSync MT5 synced deal #", dealTicket, " -> ", CharArrayToString(response));
   else
      Print("RTJ AutoSync MT5 WebRequest error HTTP ", status, " (err=", GetLastError(), ")");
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
#property version   "1.00"
#property strict

input string InpWebhookUrl = "${webhookUrl}";
input string InpSyncToken  = "${token}";
input string InpAccountLbl = "${safeAcc}";

int gLastHistoryTotal = 0;

int OnInit()
{
   gLastHistoryTotal = OrdersHistoryTotal();
   Print("RTJ AutoSync MT4 active for: ", InpAccountLbl);
   EventSetTimer(5);
   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason) { EventKillTimer(); }

void OnTimer()
{
   int total = OrdersHistoryTotal();
   if(total <= gLastHistoryTotal) return;

   for(int i = gLastHistoryTotal; i < total; i++)
   {
      if(!OrderSelect(i, SELECT_BY_POS, MODE_HISTORY)) continue;
      int type = OrderType();
      if(type != OP_BUY && type != OP_SELL) continue;

      string dir = (type == OP_BUY) ? "Buy" : "Sell";
      string dateStr = TimeToString(OrderCloseTime(), TIME_DATE);
      StringReplace(dateStr, ".", "-");
      double netPnl = OrderProfit() + OrderSwap() + OrderCommission();

      string json = StringFormat(
         "{\\"token\\":\\"%s\\",\\"trades\\":[{\\"ticket\\":\\"mt4-%d\\",\\"sym\\":\\"%s\\",\\"dir\\":\\"%s\\",\\"date\\":\\"%s\\",\\"entry\\":%.5f,\\"exit\\":%.5f,\\"sl\\":%.5f,\\"tp\\":%.5f,\\"pnl\\":%.2f,\\"lot\\":%.2f,\\"note\\":\\"Auto-sync MT4 EA\\"}]}",
         InpSyncToken, OrderTicket(), OrderSymbol(), dir, dateStr,
         OrderOpenPrice(), OrderClosePrice(), OrderStopLoss(), OrderTakeProfit(),
         netPnl, OrderLots()
      );

      char postData[];
      char response[];
      string responseHeaders;
      StringToCharArray(json, postData, 0, StringLen(json));
      string headers = "Content-Type: application/json\\r\\nX-RTJ-Token: " + InpSyncToken + "\\r\\n";

      int status = WebRequest("POST", InpWebhookUrl, headers, 8000, postData, response, responseHeaders);
      Print("RTJ AutoSync MT4 ticket #", OrderTicket(), " HTTP ", status);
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
using System.Globalization;
using System.Net.Http;
using System.Text;
using cAlgo.API;

namespace cAlgo.Robots
{
    [Robot(AccessRights = AccessRights.FullAccess)]
    public class RTJ_AutoSync_cTrader : Robot
    {
        [Parameter("Webhook URL", DefaultValue = "${webhookUrl}")]
        public string WebhookUrl { get; set; }

        [Parameter("RTJ Sync Token", DefaultValue = "${token}")]
        public string SyncToken { get; set; }

        private static readonly HttpClient Client = new HttpClient();

        protected override void OnStart()
        {
            Print("RTJ AutoSync cTrader active for account: ${safeAcc}");
            Positions.Closed += OnPositionClosed;
        }

        private async void OnPositionClosed(PositionClosedEventArgs args)
        {
            var p = args.Position;
            string dir = p.TradeType == TradeType.Buy ? "Buy" : "Sell";
            string dateStr = Server.Time.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            double exitPrice = p.TradeType == TradeType.Buy ? Symbol.Bid : Symbol.Ask;
            double lot = Symbol.VolumeInUnitsToQuantity(p.VolumeInUnits);

            string json = string.Format(
                CultureInfo.InvariantCulture,
                "{{\\"token\\":\\"{0}\\",\\"trades\\":[{{\\"ticket\\":\\"ctrader-{1}\\",\\"sym\\":\\"{2}\\",\\"dir\\":\\"{3}\\",\\"date\\":\\"{4}\\",\\"entry\\":{5:F5},\\"exit\\":{6:F5},\\"pnl\\":{7:F2},\\"lot\\":{8:F2},\\"note\\":\\"Auto-sync cTrader cBot\\"}}]}}",
                SyncToken, p.Id, p.SymbolName, dir, dateStr, p.EntryPrice, exitPrice, p.NetProfit, lot
            );

            try
            {
                using var req = new HttpRequestMessage(HttpMethod.Post, WebhookUrl);
                req.Headers.Add("X-RTJ-Token", SyncToken);
                req.Content = new StringContent(json, Encoding.UTF8, "application/json");
                var res = await Client.SendAsync(req);
                Print("RTJ AutoSync cTrader synced position #{0} HTTP {1}", p.Id, (int)res.StatusCode);
            }
            catch (Exception ex)
            {
                Print("RTJ AutoSync cTrader error: {0}", ex.Message);
            }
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
