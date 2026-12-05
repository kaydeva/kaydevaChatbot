"""Lebanese & Gulf Arabizi Pre-Processing Normalizer, Variant Dictionary & House-Style Rules.

Implements the Two-Rule Arabizi Architecture:
1. Input Understanding: Aggressive phonetic normalization, skeleton matching, French/English
   spelling unification, missing-numeral tolerance, texting slang expansion, and a wide
   synonym/variant dictionary mapping messy Arabizi to canonical tags & retrieval glosses.
2. Output Generation: Never emits unreadable consonant-only transliteration; provides a
   word-level natural fallback and routes to native house-style Arabizi replies (using
   2, 3, 5, 7, 'sh', and clean single vowels like 'kifak', 'shu', 'baddi', 'mish', 'halla2').
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field

# ─── 1. Wide Arabizi Variant -> Canonical Token & Semantic Gloss Dictionary ────

# Maps canonical semantic concept -> (canonical_tag, english_arabic_gloss, variant_list)
ARABIZI_VARIANT_CLUSTERS: dict[str, tuple[str, str, list[str]]] = {
    "greeting": (
        "intent_greeting",
        "hello hi greeting مرحبا أهلا",
        [
            "mar7aba", "marhaba", "mr7aba", "mar7ba", "marhba", "mrhaba", "mar7be", "ahla", "ahlen", "ahlan", "ahlein",
            "salam", "slm", "salem", "salaam", "salamo", "saba7", "saba7o", "sabah",
            "bonjur", "bonjour", "mesa", "masa", "ya hala", "hala", "yala", "wlk", "walak",
        ],
    ),
    "how_are_you": (
        "intent_howareyou",
        "how are you كيفك شلونك",
        [
            "kifak", "kefak", "keefak", "kifac", "kefac", "kifik", "kefik", "keefik", "kifek",
            "kefek", "kfk", "kifkon", "kefkon", "kif l 7al", "kif el hal", "kif halak", "kif 7alak",
            "shlonak", "shlonik", "shlonk", "chlonak", "shlounak", "sava",
            "shu a5barak", "shu akhbarak", "chou akhbarak", "kifak enta", "kifik enti", "tamam",
        ],
    ),
    "what": (
        "token_what",
        "what شو ماذا",
        ["shu", "shou", "chou", "cho", "shoo", "choo", "shuu", "shno", "shnu", "sheno", "esh", "aish"],
    ),
    "not": (
        "token_not",
        "not مش لا",
        ["mish", "mesh", "mch", "mech", "mou", "mo", "ma", "msh", "manne", "mani", "mana"],
    ),
    "want": (
        "token_want",
        "want need أريد بدي",
        [
            "baddi", "badde", "baddé", "bade", "badi", "bde", "beddi", "bedde", "bedé", "badii",
            "biddak", "baddak", "baddik", "badna", "baddna", "abghi", "abgi", "abi", "abbi", "widdi",
            "7abeb", "habeb", "7abbe", "habbe", "7ab", "mحتاج", "me7taj", "mehtaj", "mo7taj",
        ],
    ),
    "now": (
        "token_now",
        "now urgent الآن حالاً",
        ["halla2", "halla", "hala2", "hala", "hl2", "hal2", "halla8", "dighri", "deghri", "doghri", "fawran"],
    ),
    "thanks": (
        "intent_thankyou",
        "thank you thanks شكراً يسلمو",
        [
            "shukran", "choukran", "shokran", "chokran", "mersi", "merci", "mercii", "yeslamo",
            "yeslamou", "yislamo", "yslamo", "ya3tik", "ya3tike", "yaatik", "teslam", "tislam",
            "barak", "jazak", "mashkour", "mashkor", "thx", "ty",
        ],
    ),
    "price": (
        "token_price",
        "price pricing cost budget سعر أسعار تكلفة ميزانية",
        [
            "sa3ar", "se3er", "se3r", "sa3r", "s3r", "as3ar", "as3aar", "asaar", "saar",
            "2adeh", "2adesh", "2ade", "2adé", "adeh", "adesh", "ade", "adé", "addech", "2addech", "addeh", "qadeh", "qadesh",
            "kam", "bkam", "bikam", "btkallef", "bikallef", "tkallef", "taklefe", "taklifa",
            "ghali", "8ali", "ghale", "r5is", "rkhis", "rkhees", "mizaniye", "mizaniyeh", "budget",
            "price", "prix", "preis", "cost",
        ],
    ),
    "question": (
        "token_question",
        "question ask سؤال",
        ["so2al", "so8al", "so'al", "sou2al", "soual", "soal", "su2al", "sual", "es2al", "esal"],
    ),
    "recommend": (
        "intent_recommend",
        "recommend suggest best system advice تنصح تقترح أفضل نظام",
        [
            "btensa7", "btensa7ni", "btansah", "bansa7", "bt2tare7", "btqtereh", "tensa7ni",
            "a7san", "ahsan", "afdal", "ansab", "mneseb", "munaseb", "suitable", "recommend",
            "suggest", "shu bensa7", "shu bte2tare7", "ayya system", "aya system", "shu lezem",
            "shu lazim", "shu el 7al", "shu el hal", "7al", "hal",
        ],
    ),
    "order": (
        "intent_order",
        "order hire build make create طلب أطلب أبني أعمل",
        [
            "otlob", "2otlob", "atlob", "talab", "a3mel", "a3mal", "aamel", "3mel", "ebni", "abni",
            "sawwi", "sawi", "asawwi", "asawi", "bte3mlo", "bte3malo", "bt3mlo", "bta3mlo", "btamlo",
            "btsebno", "btabno", "bteshteghlo", "bteshte8lo", "order", "hire",
        ],
    ),
    "services": (
        "intent_services",
        "services offer build خدمات بتعملوا",
        [
            "5adamat", "khadamat", "5edmet", "khedmet", "5edme", "khedme", "services",
            "shu bt3mlo", "chou bta3mlo", "shu bte3mlo", "shu bta3mlou", "cho btaamlo", "shoo bt3mlo",
            "shu fi 3andkon", "chou fi 3andkon", "chou 3andkon", "shu 3andkon", "shu andkon", "chou andkon",
            "shu bet2admo", "shu bt2admo", "shoghlkon", "sho8lkon",
        ],
    ),
    "website": (
        "service_website",
        "website site landing page موقع إلكتروني صفحة هبوط",
        ["mawqi3", "maw2e3", "mawke3", "mawqe3", "maw2a3", "mawka3", "site", "website", "web", "landing", "page"],
    ),
    "ecommerce": (
        "service_ecommerce",
        "ecommerce online store shop متجر إلكتروني بيع أونلاين",
        ["matjar", "mahal online", "ma7al online", "store", "shop", "eshop", "ecommerce", "online store", "bi3 online", "be3 online"],
    ),
    "dashboard": (
        "service_dashboard",
        "dashboard admin panel analytics reports داشبورد لوحة تحكم تقارير",
        ["dashboard", "dashbord", "dash", "law7a", "lawha", "ta2arir", "taqarir", "arbah", "arba7", "mabi3at"],
    ),
    "mobile_app": (
        "service_mobile_app",
        "mobile app ios android application تطبيق موبايل جوال",
        ["tatbi2", "tatbiq", "tatbik", "app", "application", "mobile", "iphone", "ios", "android"],
    ),
    "crm": (
        "service_crm",
        "crm customer relationship leads follow up clients سي آر إم إدارة عملاء زباين",
        ["crm", "zabayn", "zabayen", "zbayn", "zbe2en", "zaba2en", "3omala", "omala", "leads", "motaba3a", "moutaba3a"],
    ),
    "erp": (
        "service_erp",
        "erp enterprise resource planning inventory hr payroll accounting إي آر بي نظام موارد",
        ["erp", "mowazafin", "mwazafin", "rawateb", "mo7asabe", "mohasabe", "makhzoun", "ma5zoun", "mustawda3"],
    ),
    "pos_system": (
        "service_pos",
        "pos point of sale cashier barcode inventory نقاط بيع كاشير مخزون",
        ["pos", "kashir", "cashier", "kasher", "barcode", "fawatir", "fawater", "bdo3a", "bada3a", "makhzoun", "ma5zoun"],
    ),
    "automation": (
        "service_automation",
        "automation workflow whatsapp email automatic أتمتة أوتوماتيك واتساب",
        ["automation", "whatsapp", "email", "tanbihat", "tazkir", "mawa3id", "mawa3idon"],
    ),
    "ai_agent": (
        "service_ai_agent",
        "ai agent chatbot bot smart assistant شات بوت وكيل ذكاء اصطناعي",
        ["chatbot", "chat bot", "bot", "ai", "agent", "zaka2", "zaka", "robot", "assistant"],
    ),
    "graduation": (
        "service_graduation",
        "graduation project university thesis report ppt مشروع تخرج جامعة",
        ["ta5aroj", "takharoj", "takhrug", "jam3a", "jaami3a", "jame3a", "mashrou3", "mashru3", "graduation", "thesis", "ppt"],
    ),
    "pharmacy": (
        "vertical_pharmacy",
        "pharmacy pharmacist medicine drugstore صيدلية أدوية",
        ["saydaliya", "saydaliye", "saydalye", "saydaliyeh", "farmasi", "pharmacie", "pharmacy", "adwiye", "adwiya", "dawa"],
    ),
    "clinic": (
        "vertical_clinic",
        "clinic doctor dental medical عيادة طبيب دكتور أسنان",
        ["3iyade", "3iyadeh", "3yade", "iyade", "iyadeh", "doktor", "doctor", "tabib", "tabeeb", "asnan", "clinic", "clinique"],
    ),
    "hospital": (
        "vertical_hospital",
        "hospital medical center مستشفى مركز طبي",
        ["mustashfa", "mostashfa", "moustachfa", "hospital", "hopital"],
    ),
    "restaurant": (
        "vertical_restaurant",
        "restaurant dining food menu مطعم منيو طعام",
        ["mat3am", "matam", "mata3em", "resto", "restaurant", "akel", "akl", "menu", "menyu"],
    ),
    "cafe": (
        "vertical_cafe",
        "cafe coffee shop كافيه مقهى قهوة",
        ["cafe", "kafe", "coffee", "2ahwe", "ahwe", "qahwa", "kofi"],
    ),
    "bakery": (
        "vertical_bakery",
        "bakery patisserie pastry cake shop مخبز حلويات باتيسري كيك",
        ["ma5baz", "makhbaz", "forn", "furn", "7alawiyat", "halawiyat", "patisserie", "bakery", "cake", "gateau"],
    ),
    "real_estate": (
        "vertical_real_estate",
        "real estate property broker apartments عقارات شقق وسيط",
        ["3a2arat", "3aqarat", "aqarat", "a2arat", "sha2a", "sh2a", "buyut", "byout", "ijar", "real estate", "immobilier"],
    ),
    "law_firm": (
        "vertical_law_firm",
        "law firm lawyer attorney legal محامي مكتب محاماة قانوني",
        ["mo7ami", "mohami", "mou7ami", "mo7amat", "mohamat", "qanun", "2anoun", "maktab mo7amat", "lawyer", "avocat"],
    ),
    "logistics": (
        "vertical_logistics",
        "logistics shipping delivery courier fleet شحن توصيل لوجستيات",
        ["sha7en", "shahen", "tawsil", "tawseel", "delivery", "delivry", "mandoub", "logistics", "shipping"],
    ),
    "school": (
        "vertical_school",
        "school academy students parents مدرسة أكاديمية طلاب",
        ["madrase", "madrasa", "madrsa", "akademiye", "akademya", "tullab", "tolab", "school", "ecole"],
    ),
    "gym": (
        "vertical_gym",
        "gym fitness club workout جيم نادي رياضي اشتراكات",
        ["gym", "jim", "nadi", "riyada", "ryada", "ishtirakat", "echtirakat", "fitness"],
    ),
    "beauty_salon": (
        "vertical_beauty_salon",
        "beauty salon spa barber hair صالون تجميل سبا حلاقة",
        ["salon", "saloun", "tajmil", "tajmeel", "7ela2a", "hela2a", "sha3er", "spa", "beauty"],
    ),
    "retail_store": (
        "vertical_retail_store",
        "retail store shop boutique محل متجر تجزئة بضاعة",
        ["ma7al", "mahal", "dekkan", "dukan", "boutique", "butik", "tiyab", "tyeb", "malabes", "supermarket"],
    ),
    "accounting_firm": (
        "vertical_accounting_firm",
        "accounting firm accountant tax audit مكتب محاسبة تدقيق ضرائب",
        ["mo7aseb", "mohaseb", "mo7asabe", "mohasabe", "darayeb", "tad2i2", "accounting", "comptable"],
    ),
    "employees": (
        "slot_employees",
        "employees staff team workers موظفين فريق عمل",
        ["mowazafin", "mwazafin", "mowazfin", "mwazfin", "mowazaf", "3ommal", "ommal", "shabeb", "fari2", "team", "staff"],
    ),
    "manual_excel": (
        "pain_manual",
        "manual paper excel spreadsheet يدوي ورقي إكسل دفاتر",
        ["yadawi", "yadwi", "wara2", "waraq", "daftar", "dafater", "excel", "eksel", "fawda", "mish mnazzam", "mch mnazam"],
    ),
    "help_confused": (
        "intent_help_think",
        "help confused don't know not sure idea مساعدة ما بعرف فكرة",
        [
            "mish 3aref", "mch 3aref", "mesh 3aref", "mesh aref", "mish aref", "mch aref", "mish 3rf",
            "mish 3arfe", "mch 3arfe", "ma ba3ref", "ma baaref", "ma b3ref", "ma b3rf",
            "ma ba3rif", "maba3ref", "daye3", "day3a", "sa3edni", "sa3dni", "saedni", "feker",
            "3am faker", "am faker", "fikra", "fekra", "3andi fikra", "andi fikra", "3andi mashrou3",
        ],
    ),
    "contact_kathy": (
        "intent_contact_kathy",
        "contact kathy call whatsapp email تواصل مع كاثي حجز موعد",
        ["kathy", "kathi", "cathy", "kawthar", "ehki ma3 kathy", "a7ki ma3 kathy", "ra2em kathy", "7ajez", "hajez", "maw3ad"],
    ),
    "first_option": (
        "ref_first",
        "first option #1 الخيار الأول أول خيار",
        ["awal 5iyar", "awal khiyar", "awal wa7ad", "awal wahad", "el awal", "l awal", "ra2em 1", "option 1"],
    ),
    "second_option": (
        "ref_second",
        "second option #2 الخيار الثاني تاني خيار",
        ["tani 5iyar", "tani khiyar", "tani wa7ad", "tani wahad", "el tani", "l tani", "ra2em 2", "option 2"],
    ),
    "third_option": (
        "ref_third",
        "third option #3 الخيار الثالث تالت خيار",
        ["talit 5iyar", "talet 5iyar", "talet wa7ad", "el talet", "l talet", "ra2em 3", "option 3"],
    ),
    "that_system": (
        "ref_anaphora",
        "that system this option هيدا السيستم هالنظام",
        ["heda el system", "hayda el system", "heda l system", "hayda l system", "hal system", "hal 5iyar", "hal khiyar", "hal 5edme", "heda"],
    ),
    "slang_fillers": (
        "token_slang",
        "inshallah okay fine good means إن شاء الله تمام يعني",
        [
            "nchallah", "nshalla", "inshallah", "nshallah", "ya3ne", "ya3ni", "yaani", "mdl", "mitel", "metel",
            "mni7", "mnih", "mneeh", "mnee7", "yalla", "ylla", "tayeib", "tayeb", "akid", "akeed",
            "3andi", "andi", "3andna", "andna", "3am", "am", "fiye", "fiyye", "fini", "fine", "fik", "feek",
            "bt2dar", "bte2dar", "eza", "iza", "law", "bas", "bass", "ktir", "kteer", "ktiiir", "ktirr",
            "shway", "chway", "chwey", "kaman", "kamen", "kman", "tab", "lek", "shuf", "chouf",
            "ana", "hek", "hayda", "heda", "taba3i", "taba3ak", "bl", "wl", "3al", "lal",
            "bektob", "b7ot", "jomal", "baddi a3ref", "a3ref", "nazzem", "neshteghel", "marda", "yenso",
        ],
    ),
}

# Build fast lookup tables from ARABIZI_VARIANT_CLUSTERS
_EXACT_VARIANT_TO_CLUSTER: dict[str, str] = {}
_SKELETON_TO_CLUSTER: dict[str, str] = {}
_PHONETIC_SKELETON_TO_CLUSTER: dict[str, str] = {}
_PHRASE_PHONETIC_TO_CLUSTER: dict[str, str] = {}
STRONG_ARABIZI_WORDS: set[str] = set()
STRONG_ARABIZI_SKELETONS: set[str] = set()
STRONG_PHONETIC_SKELETONS: set[str] = set()

# Words shared with English/French/German that alone should NOT mark a sentence as Arabizi
_SHARED_NON_ARABIZI_WORDS = {
    "hi", "hay", "hello", "hlw", "bonjour", "merci", "price", "prix", "preis", "cost", "budget",
    "website", "web", "site", "landing", "page", "store", "shop", "eshop", "ecommerce",
    "dashboard", "dash", "dashbord", "app", "application", "mobile", "mobil", "mobayl", "iphone", "ios", "android",
    "crm", "erp", "pos", "cashier", "barcode", "automation", "otomation", "whatsapp", "watsap", "watsab", "wats", "email", "imel",
    "chatbot", "bot", "ai", "agent", "robot", "assistant", "graduation", "thesis", "ppt",
    "pharmacy", "pharmacie", "farmasi", "clinic", "clinique", "doctor", "doktor", "hospital", "hopital",
    "restaurant", "resto", "menu", "menyu", "cafe", "kafe", "coffee", "kofi", "bakery", "patisserie", "cake", "gateau",
    "real estate", "immobilier", "lawyer", "avocat", "delivery", "delivry", "logistics", "shipping",
    "school", "ecole", "gym", "jim", "fitness", "salon", "saloun", "spa", "beauty", "boutique", "butik", "supermarket",
    "accounting", "comptable", "team", "staff", "excel", "eksel", "order", "hire", "services",
    "recommend", "suggest", "suitable", "kathy", "cathy", "kawthar", "thx", "ty", "option 1",
    "option 2", "option 3", "am", "law", "ma", "mo", "bas", "tab", "cho", "hal", "ca va", "ça va", "cava",
    "for", "ned", "need", "want", "how", "much", "my", "our", "your", "are", "you", "the", "fine", "ana", "bl", "wl", "lal",
}

# Consonant skeletons that collide with common English/French/German words (must NOT trigger Arabizi alone!)
_AMBIGUOUS_SKELETONS = {
    "mbl", "dlvr", "sln", "btk", "fr2", "frms", "rstrnt", "dshbrd", "wbst", "ksh",
    "nd", "msh", "sh", "bd", "hl", "sl", "fn", "hk", "bl", "wl", "ll", "tm", "stf",
    "fkr", "kmn", "shr", "klk", "dkt", "kfe", "jym", "br", "pr", "tr", "dr", "kr",
}


def normalize_arabizi_surface(text: str) -> str:
    """Clean surface Arabizi: lowercase, strip accents, collapse repeated chars, unify French/English consonants."""
    if not text:
        return ""
    # Strip Latin accents (baddé -> badde, ça va -> ca va)
    t = unicodedata.normalize("NFD", text.lower().strip())
    t = re.sub(r"[\u0300-\u036f]", "", t)
    # Collapse repeated letters (keefak -> kefak, shuuu -> shu, baddii -> badi, btaamlo -> btamlo)
    t = re.sub(r"(.)\1+", r"\1", t)
    # Unify French/English consonant variations
    t = t.replace("tch", "sh")
    t = t.replace("ch", "sh")  # chou -> shu, mch -> msh
    t = t.replace("kh", "5")   # khalas -> 5alas, akhbar -> a5bar
    t = t.replace("gh", "8")   # ghali -> 8ali
    t = t.replace("ph", "f")   # pharmacie -> farmasie
    t = t.replace("ou", "u")   # shou -> shu, choukran -> shukran
    t = re.sub(r"c(?=\b|[^h])", "k", t)  # kifac -> kifak, cava -> kava
    t = t.replace("'", "2")    # so'al -> so2al
    return t


def arabizi_skeleton(text: str) -> str:
    """Exact consonant skeleton normalizer:
    'Keefak', 'kifak', 'kefak', 'kifac', 'kefek', 'kiffak', 'kyfak' -> 'kfk';
    'Chou', 'Shu', 'Shoo' -> 'sh'.
    """
    t = normalize_arabizi_surface(text)
    t = t.replace("8", "2")  # unify 8/2 for fuzzy matching (so8al == so2al)
    t = t.replace("q", "2")  # mawqi3 == maw2i3, qadeh == 2adeh
    t = re.sub(r"[aeiouy]", "", t)
    t = re.sub(r"(.)\1+", r"\1", t)
    return t.strip()


def arabizi_phonetic_skeleton(text: str) -> str:
    """Numeral-insensitive phonetic pronunciation skeleton:
    Handles dropped/swapped Arabizi numerals (3<->a, 7<->h, 2/8/q/'<->'', 5<->kh):
      - 'mar7aba', 'marhaba', 'mr7ba', 'marhba' -> 'mrhb'
      - 'mch 3aref', 'mesh aref', 'mish 3rf' -> 'msh rf'
      - 'ma ba3ref', 'ma baaref', 'ma b3rf' -> 'm brf'
      - 'chou 3andkon', 'shu andkon', 'shoo 3ndkn' -> 'sh ndkn'
      - 'cho btaamlo', 'shoo bt3mlo', 'shu bta3mlou' -> 'sh btml'
    """
    t = normalize_arabizi_surface(text)
    t = t.replace("7", "h")
    t = t.replace("5", "x")
    t = t.replace("3", "")   # users frequently drop 3 or write 'a' (3aref == aref, 3andkon == andkon)
    t = t.replace("2", "").replace("8", "").replace("q", "")  # dropped glottal/qaf (2adeh == adeh, so2al == soal)
    t = re.sub(r"[aeiouyw]", "", t)
    t = re.sub(r"(.)\1+", r"\1", t)
    return re.sub(r"\s+", " ", t).strip()


def normalize_arabizi(text: str) -> str:
    """Backward-compatible helper returning normalized Arabizi surface tokens."""
    out = normalize_arabizi_surface(text)
    for d, r in (("3", "a"), ("7", "h"), ("2", "'"), ("5", "kh"), ("9", "q"), ("8", "gh")):
        out = out.replace(d, r)
    out = re.sub(r"[^a-z\u0600-\u06FF\s]", " ", out)
    return re.sub(r"\s+", " ", out).strip()


def normalize_arabizi_input(text: str) -> str:
    return arabizi_skeleton(text)


def arabizi_word_match(user_word: str, keyword: str) -> bool:
    nw = arabizi_skeleton(user_word)
    nk = arabizi_skeleton(keyword)
    if nw and nk and len(nw) >= 2 and len(nk) >= 2 and nw == nk:
        return True
    pw = arabizi_phonetic_skeleton(user_word)
    pk = arabizi_phonetic_skeleton(keyword)
    return bool(pw and pk and len(pw) >= 3 and len(pk) >= 3 and pw == pk)


def _init_variant_tables() -> None:
    for cluster_name, (_tag, _gloss, variants) in ARABIZI_VARIANT_CLUSTERS.items():
        for raw_v in variants:
            v_low = raw_v.lower().strip()
            v_surf = normalize_arabizi_surface(v_low)
            _EXACT_VARIANT_TO_CLUSTER[v_low] = cluster_name
            _EXACT_VARIANT_TO_CLUSTER[v_surf] = cluster_name
            if v_low not in _SHARED_NON_ARABIZI_WORDS and " " not in v_low:
                STRONG_ARABIZI_WORDS.add(v_low)
                STRONG_ARABIZI_WORDS.add(v_surf)
                skel = arabizi_skeleton(v_low)
                if len(skel) >= 3 and skel not in _AMBIGUOUS_SKELETONS:
                    STRONG_ARABIZI_SKELETONS.add(skel)
                    _SKELETON_TO_CLUSTER.setdefault(skel, cluster_name)
                pskel = arabizi_phonetic_skeleton(v_low)
                if len(pskel) >= 3 and pskel not in _AMBIGUOUS_SKELETONS:
                    STRONG_PHONETIC_SKELETONS.add(pskel)
                    _PHONETIC_SKELETON_TO_CLUSTER.setdefault(pskel, cluster_name)
            elif " " in v_low and v_low not in _SHARED_NON_ARABIZI_WORDS:
                STRONG_ARABIZI_WORDS.add(v_low)
                STRONG_ARABIZI_WORDS.add(v_surf)
                pphrase = arabizi_phonetic_skeleton(v_low)
                if len(pphrase.replace(" ", "")) >= 4:
                    _PHRASE_PHONETIC_TO_CLUSTER.setdefault(pphrase, cluster_name)


_init_variant_tables()


@dataclass
class ArabiziAnalysis:
    is_arabizi: bool
    dialect: str | None  # "LB" | "KH" | None
    canonical_tags: list[str] = field(default_factory=list)
    matched_clusters: list[str] = field(default_factory=list)
    semantic_expansion: str = ""
    hit_count: int = 0


_GULF_ARABIZI_MARKERS = {"shlonak", "shlonik", "shlonk", "abghi", "abgi", "abi", "abbi", "shno", "shnu", "sheno", "zain", "wayed", "wain", "wayn", "widdi", "mafi"}
_EMBEDDED_DIGIT_RE = re.compile(r"\b[a-z]*[235789][a-z]+\b|\b[a-z]+[235789][a-z]*\b", re.IGNORECASE)
_COMMON_SHORT_EN_NUMS = {"2d", "3d", "4g", "5g", "24h", "7d", "b2b", "b2c", "v2", "v3", "web3", "mp3", "mp4", "h2", "e5"}
_PURE_EN_DE_FR_CONTEXT_RE = re.compile(
    r"\b(?:how\s+mch|for\s+my|for\s+a|i\s+ned|i\s+need|i\s+want|salut|bonjour|bonsoir|comment\s+allez|ich\s+brauche|ich\s+m[öo]chte|wie\s+geht)\b",
    re.I,
)


def analyze_arabizi(text: str) -> ArabiziAnalysis:
    """Detect and analyze messy Lebanese/Gulf Arabizi even when mixed with English/French tech words."""
    if not text or re.search(r"[\u0600-\u06FF]", text):
        return ArabiziAnalysis(is_arabizi=False, dialect=None)

    from rapidfuzz.distance import DamerauLevenshtein

    surf = normalize_arabizi_surface(text)
    raw_lower = text.lower()
    tokens = re.findall(r"[a-z0-9]+", surf)
    raw_tokens = re.findall(r"[a-z0-9']+", raw_lower)
    if not tokens:
        return ArabiziAnalysis(is_arabizi=False, dialect=None)

    # Check embedded Arabizi digits (excluding tech acronyms like 3d, b2b, web3, 24h)
    embedded_hits = [
        m.group(0)
        for m in _EMBEDDED_DIGIT_RE.finditer(raw_lower)
        if m.group(0).lower() not in _COMMON_SHORT_EN_NUMS and not re.fullmatch(r"\d+[a-z]{1,2}", m.group(0).lower())
    ]

    matched_clusters: list[str] = []
    tags: list[str] = []
    glosses: list[str] = []
    strong_hits = 0
    gulf_hits = 0

    # 1. Exact & Phonetic Phrase-level matching first (catches "cho btaamlo", "mesh aref", "ma baaref", "shu andkon"!)
    for phrase in STRONG_ARABIZI_WORDS:
        if " " in phrase and (phrase in surf or phrase in raw_lower):
            cluster = _EXACT_VARIANT_TO_CLUSTER.get(phrase)
            if cluster:
                strong_hits += 2
                if cluster not in matched_clusters:
                    matched_clusters.append(cluster)

    text_pphrase = arabizi_phonetic_skeleton(text)
    if text_pphrase:
        padded_pp = f" {text_pphrase} "
        for pphrase, cluster in _PHRASE_PHONETIC_TO_CLUSTER.items():
            if f" {pphrase} " in padded_pp:
                strong_hits += 2
                if cluster not in matched_clusters:
                    matched_clusters.append(cluster)

    # 2. Token-level matching: exact surface -> consonant skeleton -> numeral-insensitive phonetic skeleton -> fuzzy skeleton
    has_other_lang_structure = bool(_PURE_EN_DE_FR_CONTEXT_RE.search(raw_lower)) and not embedded_hits
    for tok, raw_tok in zip(tokens, raw_tokens[: len(tokens)]):
        if tok in _GULF_ARABIZI_MARKERS or raw_tok in _GULF_ARABIZI_MARKERS:
            gulf_hits += 1
        if tok in _SHARED_NON_ARABIZI_WORDS or raw_tok in _SHARED_NON_ARABIZI_WORDS:
            continue
        # Guard "mch" in English "how mch"
        if raw_tok == "mch" and has_other_lang_structure:
            continue

        cluster = _EXACT_VARIANT_TO_CLUSTER.get(raw_tok) or _EXACT_VARIANT_TO_CLUSTER.get(tok)
        if cluster:
            if raw_tok in STRONG_ARABIZI_WORDS or tok in STRONG_ARABIZI_WORDS:
                strong_hits += 1
            if cluster not in matched_clusters:
                matched_clusters.append(cluster)
            continue

        skel = arabizi_skeleton(raw_tok)
        if len(skel) >= 3 and skel in STRONG_ARABIZI_SKELETONS and skel not in _AMBIGUOUS_SKELETONS:
            c2 = _SKELETON_TO_CLUSTER.get(skel)
            if c2:
                strong_hits += 1
                if c2 not in matched_clusters:
                    matched_clusters.append(c2)
                continue

        pskel = arabizi_phonetic_skeleton(raw_tok)
        if len(pskel) >= 3 and pskel in STRONG_PHONETIC_SKELETONS and pskel not in _AMBIGUOUS_SKELETONS:
            # Skip single-token phonetic collision inside clear English/French/German sentences
            if not (has_other_lang_structure and len(pskel) <= 3):
                c3 = _PHONETIC_SKELETON_TO_CLUSTER.get(pskel)
                if c3:
                    strong_hits += 1
                    if c3 not in matched_clusters:
                        matched_clusters.append(c3)
                    continue

        # 3. Fuzzy skeleton fallback ONLY if the message already has a real Arabizi signal (prevents hijacking EN/FR/DE!)
        if (strong_hits >= 1 or embedded_hits) and len(pskel) >= 4 and not has_other_lang_structure:
            best_c: str | None = None
            for ref_pskel, ref_cluster in _PHONETIC_SKELETON_TO_CLUSTER.items():
                if len(ref_pskel) >= 4 and abs(len(pskel) - len(ref_pskel)) <= 1 and pskel[0] == ref_pskel[0]:
                    if DamerauLevenshtein.distance(pskel, ref_pskel) == 1:
                        best_c = ref_cluster
                        break
            if best_c:
                strong_hits += 1
                if best_c not in matched_clusters:
                    matched_clusters.append(best_c)

    is_arabizi = bool(embedded_hits) or strong_hits >= 1
    if not is_arabizi:
        return ArabiziAnalysis(is_arabizi=False, dialect=None)

    for c in matched_clusters:
        tag, gloss, _ = ARABIZI_VARIANT_CLUSTERS[c]
        tags.append(tag)
        glosses.append(gloss)

    dialect = "KH" if gulf_hits >= 1 else "LB"
    expansion = f"{text} | {' '.join(dict.fromkeys(glosses))}" if glosses else text

    return ArabiziAnalysis(
        is_arabizi=True,
        dialect=dialect,
        canonical_tags=tags,
        matched_clusters=matched_clusters,
        semantic_expansion=expansion,
        hit_count=strong_hits + len(embedded_hits),
    )


def expand_arabizi_for_retrieval(text: str) -> str:
    """Enrich messy Arabizi with clean English + Arabic domain glosses for Qdrant hybrid search."""
    analysis = analyze_arabizi(text)
    if analysis.semantic_expansion:
        return analysis.semantic_expansion
    return text


def arabizi_transliterate(text: str) -> str:
    """Emergency readable fallback ONLY if an Arabic-script string lacks a native house-style Arabizi reply."""
    if not text or not re.search(r"[\u0600-\u06FF]", text):
        return text
    # Clean word-level replacements first for readable Lebanese house-style fallback
    word_map = {
        "مرحباً": "Mar7aba", "مرحبا": "Mar7aba", "أهلاً": "Ahla", "أهلا": "Ahla",
        "شكراً": "Shukran", "شكرا": "Shukran", "كيفك": "kifak", "شو": "shu",
        "بدي": "baddi", "موقع": "website", "داشبورد": "dashboard", "تطبيق": "app",
        "نظام": "system", "سيستم": "system", "مشروع": "mashrou3", "سعر": "se3er",
        "أسعار": "as3ar", "عملاء": "zabayn", "زباين": "zabayn", "مخزون": "inventory",
        "صيدلية": "saydaliye", "عيادة": "3iyade", "مطعم": "mat3am", "ممتاز": "momtaz",
        "رائع": "ra2e3", "تواصل": "tawasol", "واتساب": "WhatsApp", "إيميل": "email",
    }
    out = text
    for ar_w, lat_w in word_map.items():
        out = out.replace(ar_w, lat_w)
    # Only transliterate leftover Arabic chars if any remain
    char_map = {
        "ا": "a", "أ": "a", "إ": "e", "آ": "a", "ب": "b", "ت": "t", "ث": "th", "ج": "j",
        "ح": "7", "خ": "5", "د": "d", "ذ": "z", "ر": "r", "ز": "z", "س": "s", "ش": "sh",
        "ص": "s", "ض": "d", "ط": "t", "ظ": "z", "ع": "3", "غ": "8", "ف": "f", "ق": "2",
        "ك": "k", "ل": "l", "م": "m", "ن": "n", "ه": "h", "و": "w", "ي": "i", "ى": "a",
        "ة": "e", "ء": "2", "ؤ": "2", "ئ": "2",
    }
    result = "".join(char_map.get(ch, "" if "\u0600" <= ch <= "\u06ff" else ch) for ch in out)
    return re.sub(r"(.)\1{2,}", r"\1\1", result)
