const ARABIC_CHAR_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

/** Detect whether text contains Arabic script so bidi layout can remain crisp. */
export function containsArabic(text: string): boolean {
  return ARABIC_CHAR_REGEX.test(text);
}

/** Return an appropriate HTML dir attribute for mixed Arabic/English metadata. */
export function getTextDir(text: string): 'auto' {
  void containsArabic;
  return text ? 'auto' : 'auto';
}
