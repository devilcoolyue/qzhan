// 订单页顶上的「一张订单怎么走」。
// 店主最常问的是「顾客付了钱怎么还没发货」：用收款码收钱时，第 3 步要店主自己点「确认到账」。三条流程一看就知道哪一步要自己动手。
// 平时收成一行，放在订单页最下面（2026-12-30）。
import { FlowLegend, FlowSteps } from "./ui";

export function OrderFlows() {
  return (
    <details className="adm-moreset adm-orderflows">
      <summary>一张订单怎么走：哪一步要你动手</summary>
      <div className="adm-moreset-body">
        <div className="adm-orderflows-one">
          <h3>用收款码收钱 <small>顾客付了钱还没发货？因为第 3 步要你点一下</small></h3>
          <FlowSteps name="一单" steps={[
            { label: "顾客下单" },
            { label: "顾客扫码付款", hint: "传付款截图或交易单号" },
            { label: "你核对到账，点「确认到账」", hint: "在「订单 › 要处理」", state: "you" },
            { label: "自动发货", state: "auto" },
            { label: "完成" },
          ]} />
        </div>
        <div className="adm-orderflows-one">
          <h3>自动到账的收款方式 <small>USDT 自动确认、官方支付宝、Stripe 这类：全程不用你动手</small></h3>
          <FlowSteps name="一单" steps={[
            { label: "顾客下单" },
            { label: "顾客付款" },
            { label: "自动确认到账", state: "auto" },
            { label: "自动发货", state: "auto" },
            { label: "完成", hint: "你什么都不用做" },
          ]} />
        </div>
        <div className="adm-orderflows-one">
          <h3>你自己发货的商品 <small>上架时选了「我自己发货」或「顾客填账号，我来充值」</small></h3>
          <FlowSteps name="发货" steps={[
            { label: "顾客付款", hint: "收款码的要先确认到账" },
            { label: "订单进「要处理」", hint: "绑了 Telegram 会提醒你", state: "auto" },
            { label: "你把东西发给顾客", hint: "或者按顾客填的账号充好", state: "you" },
            { label: "你点「完成」", state: "you" },
          ]} />
        </div>
        <FlowLegend />
      </div>
    </details>
  );
}
