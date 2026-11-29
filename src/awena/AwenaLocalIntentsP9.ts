// Local, exact intents: no translation model or network needed for these phrases.
// Never rewrite a free-form question or a gameplay command.
const phrases: Record<string, [string, string, string, string]> = {
 fr: ['oui|oui merci','plus de détails|détails|toutes les règles','règles|but du jeu','configuration'],
 en: ['yes|yes please','more details|details|all the rules','rules|objective of the game','configuration|settings'],
 es: ['sí|sí por favor','más detalles|detalles|todas las reglas','reglas|objetivo del juego','configuración'],
 de: ['ja|ja bitte','mehr details|details|alle regeln','regeln|spielziel','konfiguration'],
 it: ['sì|sì grazie','più dettagli|dettagli|tutte le regole','regole|obiettivo del gioco','configurazione'],
 nl: ['ja|ja graag','meer details|details|alle regels','regels|doel van het spel','configuratie'],
 pt: ['sim|sim por favor','mais detalhes|detalhes|todas as regras','regras|objetivo do jogo','configuração'],
 pl: ['tak|tak proszę','więcej szczegółów|szczegóły|wszystkie zasady','zasady|cel gry','konfiguracja'],
 ro: ['da|da te rog','mai multe detalii|detalii|toate regulile','reguli|scopul jocului','configurare'],
 sr: ['да|da','више детаља|više detalja|детаљи','правила|pravila|циљ игре','подешавање|podešavanje'],
 hr: ['da|da molim','više detalja|detalji|sva pravila','pravila|cilj igre','postavke'],
 da: ['ja|ja tak','flere detaljer|detaljer|alle regler','regler|spillets mål','konfiguration'],
 no: ['ja|ja takk','flere detaljer|detaljer|alle regler','regler|spillets mål','konfigurasjon'],
 sv: ['ja|ja tack','mer information|fler detaljer|detaljer|alla regler','regler|spelets mål','konfiguration'],
 is: ['já|já takk','nánari upplýsingar|allar reglur','reglur|markmið leiksins','stillingar'],
 cs: ['ano|ano prosím','více podrobností|podrobnosti|všechna pravidla','pravidla|cíl hry','konfigurace'],
 tr: ['evet|evet lütfen','daha fazla ayrıntı|ayrıntılar|tüm kurallar','kurallar|oyunun amacı','yapılandırma'],
 ru: ['да|да пожалуйста','подробнее|детали|все правила','правила|цель игры','настройка'],
 ar: ['نعم|نعم من فضلك','مزيد من التفاصيل|تفاصيل|كل القواعد','القواعد|هدف اللعبة','الإعداد'],
 hi: ['हाँ|हां|हाँ कृपया','अधिक जानकारी|विवरण|सभी नियम','नियम|खेल का उद्देश्य','कॉन्फ़िगरेशन'],
 zh: ['是的|是|好的','更多详情|详细规则|详情|所有规则','规则|游戏目标','配置'],
 ja: ['はい|お願いします','もっと詳しく|詳細|すべてのルール','ルール|ゲームの目的','設定'],
};
export function isAwenaInternalPrompt(value: string): boolean {
 return /^MSS-(?:REGLES|GUIDE|TRAINING|SPORT|ACTIVE|COACH)-DETAIL:[a-z0-9_-]+(?::[a-z0-9_-]+)?$/i.test(value);
}
function normalize(value: string) { return value.normalize('NFC').toLowerCase().replace(/[!?.,。！？،؟]+$/u, '').trim().replace(/\s+/g,' '); }
export function localAwenaQuestion(value: string, lang: string): string | undefined {
 if (isAwenaInternalPrompt(value)) return value;
 const row = phrases[lang.toLowerCase().split('-')[0]];
 const q = normalize(value);
 const index = row?.findIndex(group => group.split('|').some(alias => normalize(alias) === q)) ?? -1;
 return ['oui','plus de détails','règles','configuration'][index];
}
export function awenaLocalDetailLabel(lang: string): string {
 return phrases[lang.toLowerCase().split('-')[0]]?.[1].split('|')[0] || 'Plus de détails';
}
