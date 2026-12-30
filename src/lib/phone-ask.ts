/**
 * Asks for the country code when we cannot tell the country of a phone number, for every lead
 * form. Asked once per number: sent again unchanged, the lead goes through as typed, so nobody
 * gets stuck. A slow or failed check never holds up a lead either. A number that cannot exist (all
 * zeros) is asked once too: with an e-mail address the team can still reach the lead.
 */
import { checkPhone } from "./phone-check.functions";
import { isImpossiblePhone, placePhone } from "./phone-e164";

const TEXT: Record<string, string> = {
  nl: "We herkennen dit nummer niet. Zet je landcode ervoor, bijvoorbeeld +31 of +32, en kijk de cijfers even na.",
  en: "We don't recognise this number. Please add your country code, for example +44 or +40, and check the digits.",
  fr: "Nous ne reconnaissons pas ce numéro. Ajoutez l'indicatif de votre pays, par exemple +33 ou +32, et vérifiez les chiffres.",
  de: "Wir erkennen diese Nummer nicht. Bitte ergänzen Sie die Landesvorwahl, zum Beispiel +49 oder +43, und prüfen Sie die Ziffern.",
  es: "No reconocemos este número. Añada el prefijo de su país, por ejemplo +34 o +32, y compruebe las cifras.",
  pl: "Nie rozpoznajemy tego numeru. Proszę dodać numer kierunkowy kraju, na przykład +48 lub +32, i sprawdzić cyfry.",
};

const IMPOSSIBLE: Record<string, string> = {
  nl: "Dit nummer klopt niet. Vul een nummer in waarop we je kunnen bereiken.",
  en: "This number is not correct. Please enter a number where we can reach you.",
  fr: "Ce numéro n'est pas correct. Indiquez un numéro où nous pouvons vous joindre.",
  de: "Diese Nummer stimmt nicht. Bitte geben Sie eine Nummer an, unter der wir Sie erreichen.",
  es: "Este número no es correcto. Indique un número en el que podamos localizarle.",
  pl: "Ten numer jest nieprawidłowy. Proszę podać numer, pod którym możemy się skontaktować.",
};

const asked = new Set<string>();

/** The question to show under the form, or null when the number is fine. */
export async function askCountryCode(phone: string, language: string): Promise<string | null> {
  const key = phone.replace(/[^\d+]/g, "");
  if (!key) return null;
  if (asked.has(key)) return null;
  if (isImpossiblePhone(phone)) {
    asked.add(key);
    return IMPOSSIBLE[language.slice(0, 2)] ?? IMPOSSIBLE["en"]!;
  }
  // Typed with a country code we recognise: no need to ask the server.
  if (/^(\+|00)/.test(key) && placePhone(phone).sure) return null;
  const answer = await Promise.race([
    checkPhone({ data: { phone, language } }).catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
  ]);
  if (!answer || answer.sure) return null;
  asked.add(key);
  return TEXT[language.slice(0, 2)] ?? TEXT["en"]!;
}
