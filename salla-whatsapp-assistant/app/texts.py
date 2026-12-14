"""Fixed customer-facing texts (Arabic first, English when the customer writes in English)."""
from __future__ import annotations

import re

_ARABIC = re.compile(r"[؀-ۿݐ-ݿࢠ-ࣿ]")

# Words that hand the chat to a person, checked before any AI call.
HANDOVER_KEYWORDS = (
    "موظف", "انسان", "إنسان", "شخص حقيقي", "خدمة العملاء", "كلم موظف", "ابي موظف", "أبي موظف",
    "human", "agent", "real person", "representative", "customer service",
)


def is_arabic(text: str | None) -> bool:
    return bool(text and _ARABIC.search(text))


def lang_of(text: str | None) -> str:
    # Arabic is the default: English only when the message has Latin letters and no Arabic.
    if text and not is_arabic(text) and re.search(r"[A-Za-z]", text):
        return "en"
    return "ar"


def wants_human(text: str | None) -> bool:
    t = (text or "").strip().lower()
    for k in HANDOVER_KEYWORDS:
        if is_arabic(k):
            if k in t:
                return True
        elif re.search(r"\b" + re.escape(k) + r"\b", t):   # whole words only for English
            return True
    return False


TEXTS = {
    "disclosure": {
        "ar": "مرحباً بك في {store} 👋\nأنا مساعد آلي (ذكاء اصطناعي) أجيب عن المنتجات والطلبات والشحن والاسترجاع. "
              "للتحدث مع موظف اكتب: موظف",
        "en": "Welcome to {store} 👋\nI'm an automated (AI) assistant for products, orders, shipping and returns. "
              "To talk to a person, type: agent",
    },
    "off_topic": {
        "ar": "عذراً، أستطيع المساعدة فقط في ما يخص {store}: المنتجات والأسعار والتوفر، وحالة طلبك، والشحن والاسترجاع. "
              "كيف أقدر أخدمك في ذلك؟",
        "en": "Sorry, I can only help with {store}: products, prices and stock, your order status, shipping and returns. "
              "How can I help with those?",
    },
    "handover": {
        "ar": "تم تحويل محادثتك إلى أحد موظفي {store}، وسيرد عليك في أقرب وقت خلال ساعات العمل. شكراً لصبرك 🙏",
        "en": "I've passed your chat to a member of the {store} team. They'll reply as soon as possible during working hours. Thank you!",
    },
    "error": {
        "ar": "عذراً، حدث خلل مؤقت. حاول مرة أخرى بعد قليل، أو اكتب: موظف للتحدث مع شخص.",
        "en": "Sorry, something went wrong. Please try again shortly, or type: agent to talk to a person.",
    },
    "unsupported_type": {
        "ar": "أستطيع حالياً قراءة الرسائل النصية فقط. اكتب سؤالك من فضلك، أو اكتب: موظف للتحدث مع شخص.",
        "en": "I can only read text messages for now. Please type your question, or type: agent to talk to a person.",
    },
}


def t(key: str, lang: str, store: str) -> str:
    return TEXTS[key][lang].format(store=store)
