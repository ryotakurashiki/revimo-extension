// -----------------------------------------------------------------------
// Selectors - DOM変更時はここだけ修正する
// -----------------------------------------------------------------------
const SELECTORS = {
  reviewCard: ".gr-review-card",
  ratingBadge: '[data-test-id="review-badge"] .bui-review-score__badge',
  guestName: '[data-test-id="review-guest-name"]',
  reviewDate: ".gr-review-score__date",
  reviewTitle: '[data-test-id="review-title"]',
  positiveText:
    '[data-test-id="positive-text"] .gr-review-card__comment-text span',
  negativeText:
    '[data-test-id="negative-text"] .gr-review-card__comment-text span',
  replyButton: ".bui-button--secondary",
} as const;

// TODO: Revimoアプリの実際のURLに変更する
const REVIMO_URL = "http://localhost:3000/generate";

const INJECTED_ATTR = "data-revimo-injected";

// -----------------------------------------------------------------------
// 型定義
// -----------------------------------------------------------------------
interface RevimoInput {
  ota: string;
  reviewText: string | null;
  rating: number | null;
  guestName: string | null;
  nationality: string | null;
  roomType: string | null;
  nights: number | null;
  reviewDate: string | null;
}

// -----------------------------------------------------------------------
// 抽出関数 - 各フィールドは独立したtry-catchで囲む
// -----------------------------------------------------------------------

function extractRating(card: Element): number | null {
  try {
    const el = card.querySelector(SELECTORS.ratingBadge);
    if (!el) return null;
    // aria-label="10" を優先、なければtextContent
    const raw =
      el.getAttribute("aria-label") ?? el.textContent?.trim() ?? null;
    if (!raw) return null;
    const num = parseFloat(raw);
    return isNaN(num) ? null : num;
  } catch {
    return null;
  }
}

function extractGuestAndNationality(card: Element): {
  guestName: string | null;
  nationality: string | null;
} {
  try {
    const el = card.querySelector(SELECTORS.guestName);
    const text = el?.textContent?.trim();
    if (!text) return { guestName: null, nationality: null };

    // フォーマット: "Eusebio, fr" または "Eusebio"
    const commaIdx = text.lastIndexOf(", ");
    if (commaIdx !== -1) {
      return {
        guestName: text.slice(0, commaIdx).trim() || null,
        nationality: text.slice(commaIdx + 2).trim().toUpperCase() || null,
      };
    }
    return { guestName: text, nationality: null };
  } catch {
    return { guestName: null, nationality: null };
  }
}

function extractDate(card: Element): string | null {
  try {
    const el = card.querySelector(SELECTORS.reviewDate);
    const text = el?.textContent?.trim();
    if (!text) return null;

    // ベトナム語フォーマット: "8 tháng 3 2026" → "2026-03-08"
    const match = text.match(/(\d{1,2})\s+tháng\s+(\d{1,2})\s+(\d{4})/);
    if (match) {
      const day = match[1].padStart(2, "0");
      const month = match[2].padStart(2, "0");
      const year = match[3];
      return `${year}-${month}-${day}`;
    }
    return null;
  } catch {
    return null;
  }
}

function extractReviewText(card: Element): string | null {
  try {
    const parts: string[] = [];

    const title = card.querySelector(SELECTORS.reviewTitle)?.textContent?.trim();
    if (title) parts.push(title);

    const positive = card
      .querySelector(SELECTORS.positiveText)
      ?.textContent?.trim();
    if (positive) parts.push(positive);

    const negative = card
      .querySelector(SELECTORS.negativeText)
      ?.textContent?.trim();
    if (negative) parts.push(negative);

    return parts.length > 0 ? parts.join("\n") : null;
  } catch {
    return null;
  }
}

function extractReviewData(card: Element): RevimoInput {
  const { guestName, nationality } = extractGuestAndNationality(card);
  return {
    ota: "Booking.com",
    reviewText: extractReviewText(card),
    rating: extractRating(card),
    guestName,
    nationality,
    roomType: null,
    nights: null,
    reviewDate: extractDate(card),
  };
}

// -----------------------------------------------------------------------
// ボタン生成・注入
// -----------------------------------------------------------------------

function createButton(): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = "Generate Reply with Revimo";
  btn.style.cssText = `
    background-color: #6366f1;
    color: #ffffff;
    border: none;
    border-radius: 4px;
    padding: 8px 16px;
    font-size: 14px;
    font-weight: 500;
    line-height: 1.5;
    cursor: pointer;
    transition: background-color 0.15s ease;
  `;
  btn.addEventListener("mouseenter", () => {
    btn.style.backgroundColor = "#4f46e5";
  });
  btn.addEventListener("mouseleave", () => {
    btn.style.backgroundColor = "#6366f1";
  });
  return btn;
}

function injectButton(card: Element): void {
  if (card.hasAttribute(INJECTED_ATTR)) return;
  card.setAttribute(INJECTED_ATTR, "true");

  const btn = createButton();

  btn.addEventListener("click", async () => {
    const data = extractReviewData(card);
    await chrome.storage.local.set({ revimoInput: data });
    chrome.runtime.sendMessage({ type: "OPEN_REVIMO_TAB" });
  });

  // 返信ボタン（.bui-button--secondary）の親divの下に、
  // 少し隙間を空けて独立したdivとして配置する
  const replyBtn = card.querySelector(SELECTORS.replyButton);
  const wrapper = document.createElement("div");
  wrapper.style.marginTop = "8px";
  wrapper.appendChild(btn);

  if (replyBtn?.parentElement) {
    replyBtn.parentElement.insertAdjacentElement("afterend", wrapper);
  } else {
    card.appendChild(wrapper);
  }
}

function injectAllButtons(): void {
  document.querySelectorAll(SELECTORS.reviewCard).forEach(injectButton);
}

// -----------------------------------------------------------------------
// 初期実行 + 無限スクロール対応
// -----------------------------------------------------------------------

injectAllButtons();

const observer = new MutationObserver(() => {
  injectAllButtons();
});

observer.observe(document.body, { childList: true, subtree: true });
