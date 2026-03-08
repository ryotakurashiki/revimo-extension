import { REVIMO_URL } from "../constants";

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
  translationDone: '[data-test-id="translation-done"]',
  translationToggleButton:
    '[data-test-id="translation-done"] button.bui-link--primary',
  replyButton: ".bui-button--secondary",
} as const;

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
    const vn = text.match(/(\d{1,2})\s+tháng\s+(\d{1,2})\s+(\d{4})/i);
    if (vn) {
      const day = vn[1].padStart(2, "0");
      const month = vn[2].padStart(2, "0");
      const year = vn[3];
      return `${year}-${month}-${day}`;
    }

    // 英語フォーマット: "Feb 21, 2026" / "February 21, 2026"
    const enMonthMap: Record<string, string> = {
      jan: "01",
      january: "01",
      feb: "02",
      february: "02",
      mar: "03",
      march: "03",
      apr: "04",
      april: "04",
      may: "05",
      jun: "06",
      june: "06",
      jul: "07",
      july: "07",
      aug: "08",
      august: "08",
      sep: "09",
      sept: "09",
      september: "09",
      oct: "10",
      october: "10",
      nov: "11",
      november: "11",
      dec: "12",
      december: "12",
    };

    const en = text.match(/^([A-Za-z]{3,9})\s+(\d{1,2}),\s*(\d{4})$/);
    if (en) {
      const month = enMonthMap[en[1].toLowerCase()];
      if (!month) return null;
      const day = en[2].padStart(2, "0");
      const year = en[3];
      return `${year}-${month}-${day}`;
    }

    // 追加フォールバック: "21 Feb 2026" / "21 February 2026"
    const enAlt = text.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/);
    if (enAlt) {
      const month = enMonthMap[enAlt[2].toLowerCase()];
      if (!month) return null;
      const day = enAlt[1].padStart(2, "0");
      const year = enAlt[3];
      return `${year}-${month}-${day}`;
    }

    return null;
  } catch {
    return null;
  }
}

function extractReviewText(card: Element): string | null {
  try {
    const sections: string[] = [];

    const title = card.querySelector(SELECTORS.reviewTitle)?.textContent?.trim();
    if (title) sections.push(title);

    const positive = card
      .querySelector(SELECTORS.positiveText)
      ?.textContent?.trim();
    if (positive) sections.push(`[positive] ${positive}`);

    const negative = card
      .querySelector(SELECTORS.negativeText)
      ?.textContent?.trim();
    if (negative) sections.push(`[negative] ${negative}`);

    return sections.length > 0 ? sections.join("\n") : null;
  } catch {
    return null;
  }
}

async function ensureOriginalReviewText(card: Element): Promise<void> {
  try {
    const wrapper = card.querySelector(SELECTORS.translationDone);
    if (!wrapper) return;

    const button = card.querySelector(SELECTORS.translationToggleButton);
    if (!(button instanceof HTMLElement)) return;

    const before = extractReviewText(card);
    button.click();

    // 翻訳文から原文への切り替えを少し待つ
    for (let i = 0; i < 10; i++) {
      await new Promise((resolve) => setTimeout(resolve, 150));
      const after = extractReviewText(card);
      if (after && after !== before) return;
    }
  } catch {
    // 切り替え失敗時は既存表示テキストで続行
  }
}

async function extractReviewData(card: Element): Promise<RevimoInput> {
  await ensureOriginalReviewText(card);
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
    const data = await extractReviewData(card);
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
