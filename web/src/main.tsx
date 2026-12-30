import { spaceQueryClient } from "./sdk";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { StepUpHost } from "./StepUpHost";
import { applyShopDark } from "./HelloSplash";
import "./theme.css";
import "./glass.css";
import "./hellomy.css";
import "./warm.css"; // 兑换页、等待动画和其余店铺页面的暖彩样子
import "./glass-admin.css";
import "./icons.css"; // 按钮前面的图标 (data-ic)

applyShopDark(); // 深色模式：每个页面都算数（兑换页、条款页没有自己的开关逻辑），在画第一笔之前

const rootEl = document.querySelector<HTMLElement>("[data-generated-space-root]");
if (!rootEl) {
  throw new Error("missing generated space root element");
}

// If you edit this file: keep `<QueryClientProvider client={spaceQueryClient}>`
// wrapping the app (every space shares the SDK's QueryClient), and keep
// BOTH the `hatch-space-root` class AND the `data-hatch-space-root`
// attribute on the outer div. The SDK styles select on
// `.hatch-space-root[data-hatch-space-root]` to apply mobile safe-area
// insets (notches, gesture bars, etc.), correct viewport sizing, and the
// hosting header/chrome offsets — dropping either breaks layout silently.
createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={spaceQueryClient}>
      <div className="hatch-space-root" data-hatch-space-root>
        <App />
        <StepUpHost />
      </div>
    </QueryClientProvider>
  </StrictMode>,
);
