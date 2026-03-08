// Agoda review page integration
// Extracts review data from each review card and sends it to Revimo.

const SELECTORS = {
  reviewCard: '[data-testid="review-card"]',
  rating: '[data-testid="review-score"]',
  guestName: '[data-testid="reviewer-name"]',
  nationality: '[data-testid="reviewer-country-name"]',
  roomType: '[data-testid="room-type"]',
  lengthOfStay: '[data-testid="length-of-stay"]',
  reviewTitle: '[data-testid="review-title"]',
  reviewText: '[data-testid="review-text"]',
  detailsLink: '[data-testid="review-details-link"]',
} as const;

const INJECTED_ATTR = "data-revimo-injected-agoda";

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

function cleanText(text: string | null | undefined): string | null {
  const value = text?.trim();
  return value ? value : null;
}

function extractRating(card: Element): number | null {
  try {
    const raw = cleanText(card.querySelector(SELECTORS.rating)?.textContent);
    if (!raw) return null;
    const num = parseFloat(raw.replace(",", "."));
    return Number.isNaN(num) ? null : num;
  } catch {
    return null;
  }
}

function extractNights(card: Element): number | null {
  try {
    const text = cleanText(card.querySelector(SELECTORS.lengthOfStay)?.textContent);
    if (!text) return null;

    // Examples: "November 2025 (1 night)", "November 2025 (1 đêm)"
    const match = text.match(/\(([^)]*)\)/);
    const source = match ? match[1] : text;
    const numMatch = source.match(/(\d{1,3})/);
    if (!numMatch) return null;

    const nights = parseInt(numMatch[1], 10);
    return Number.isNaN(nights) ? null : nights;
  } catch {
    return null;
  }
}

function extractReviewText(card: Element): string | null {
  try {
    const title = cleanText(card.querySelector(SELECTORS.reviewTitle)?.textContent);
    const body = cleanText(card.querySelector(SELECTORS.reviewText)?.textContent);

    if (title && body) return `${title}\n${body}`;
    return title ?? body;
  } catch {
    return null;
  }
}

function getTodayYmd(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function extractReviewData(card: Element): RevimoInput {
  return {
    ota: "Agoda",
    reviewText: extractReviewText(card),
    rating: extractRating(card),
    guestName: cleanText(card.querySelector(SELECTORS.guestName)?.textContent),
    nationality: cleanText(card.querySelector(SELECTORS.nationality)?.textContent),
    roomType: cleanText(card.querySelector(SELECTORS.roomType)?.textContent),
    nights: extractNights(card),
    reviewDate: getTodayYmd(),
  };
}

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

  const wrapper = document.createElement("div");
  wrapper.style.marginTop = "8px";
  wrapper.appendChild(btn);

  const detailsLink = card.querySelector(SELECTORS.detailsLink);
  if (detailsLink?.parentElement) {
    detailsLink.parentElement.insertAdjacentElement("afterend", wrapper);
    return;
  }

  card.appendChild(wrapper);
}

function injectAllButtons(): void {
  document.querySelectorAll(SELECTORS.reviewCard).forEach(injectButton);
}

injectAllButtons();

const observer = new MutationObserver(() => {
  injectAllButtons();
});

observer.observe(document.body, { childList: true, subtree: true });
