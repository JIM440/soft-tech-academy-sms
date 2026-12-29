/** Cameroon administrative data from Open Admin Data, sourced from OCHA COD-AB Cameroon (CC BY 4.0). */
export type CameroonRegion = { code: string; en: string; fr: string };
export type CameroonSubdivision = { code: string; regionCode: string; en: string; fr: string };
export type CameroonLocality = { code: string; regionCode: string; subdivisionCode: string; en: string; fr: string };

export const CAMEROON_REGIONS: CameroonRegion[] = [
  {
    "code": "CM001",
    "en": "Adamawa",
    "fr": "Adamaoua"
  },
  {
    "code": "CM002",
    "en": "Centre",
    "fr": "Centre"
  },
  {
    "code": "CM003",
    "en": "East",
    "fr": "Est"
  },
  {
    "code": "CM004",
    "en": "Far North",
    "fr": "Extrême-Nord"
  },
  {
    "code": "CM005",
    "en": "Littoral",
    "fr": "Littoral"
  },
  {
    "code": "CM006",
    "en": "North",
    "fr": "Nord"
  },
  {
    "code": "CM007",
    "en": "North-West",
    "fr": "Nord-Ouest"
  },
  {
    "code": "CM009",
    "en": "South",
    "fr": "Sud"
  },
  {
    "code": "CM010",
    "en": "South-West",
    "fr": "Sud-Ouest"
  },
  {
    "code": "CM008",
    "en": "West",
    "fr": "Ouest"
  }
];
export const CAMEROON_SUBDIVISIONS: CameroonSubdivision[] = [
  {
    "code": "CM001001",
    "regionCode": "CM001",
    "en": "Djérem",
    "fr": "Djérem"
  },
  {
    "code": "CM001002",
    "regionCode": "CM001",
    "en": "Faro-et-Déo",
    "fr": "Faro-et-Déo"
  },
  {
    "code": "CM001003",
    "regionCode": "CM001",
    "en": "Mayo-Banyo",
    "fr": "Mayo-Banyo"
  },
  {
    "code": "CM001004",
    "regionCode": "CM001",
    "en": "Mbéré",
    "fr": "Mbéré"
  },
  {
    "code": "CM001005",
    "regionCode": "CM001",
    "en": "Vina",
    "fr": "Vina"
  },
  {
    "code": "CM002001",
    "regionCode": "CM002",
    "en": "Haute-Sanaga",
    "fr": "Haute-Sanaga"
  },
  {
    "code": "CM002002",
    "regionCode": "CM002",
    "en": "Lekié",
    "fr": "Lekié"
  },
  {
    "code": "CM002003",
    "regionCode": "CM002",
    "en": "Mbam-et-Inoubou",
    "fr": "Mbam-et-Inoubou"
  },
  {
    "code": "CM002004",
    "regionCode": "CM002",
    "en": "Mbam-et-Kim",
    "fr": "Mbam-et-Kim"
  },
  {
    "code": "CM002005",
    "regionCode": "CM002",
    "en": "Mefou-et-Afamba",
    "fr": "Mefou-et-Afamba"
  },
  {
    "code": "CM002006",
    "regionCode": "CM002",
    "en": "Mefou-et-Akono",
    "fr": "Mefou-et-Akono"
  },
  {
    "code": "CM002007",
    "regionCode": "CM002",
    "en": "Mfoundi",
    "fr": "Mfoundi"
  },
  {
    "code": "CM002008",
    "regionCode": "CM002",
    "en": "Nyong-et-Kellé",
    "fr": "Nyong-et-Kellé"
  },
  {
    "code": "CM002009",
    "regionCode": "CM002",
    "en": "Nyong-et-Mfoumou",
    "fr": "Nyong-et-Mfoumou"
  },
  {
    "code": "CM002010",
    "regionCode": "CM002",
    "en": "Nyong-et-So'o",
    "fr": "Nyong-et-So'o"
  },
  {
    "code": "CM003001",
    "regionCode": "CM003",
    "en": "Boumba-et-Ngoko",
    "fr": "Boumba-et-Ngoko"
  },
  {
    "code": "CM003002",
    "regionCode": "CM003",
    "en": "Haut-Nyong",
    "fr": "Haut-Nyong"
  },
  {
    "code": "CM003003",
    "regionCode": "CM003",
    "en": "Kadey",
    "fr": "Kadey"
  },
  {
    "code": "CM003004",
    "regionCode": "CM003",
    "en": "Lom-et-Djérem",
    "fr": "Lom-et-Djérem"
  },
  {
    "code": "CM004001",
    "regionCode": "CM004",
    "en": "Diamaré",
    "fr": "Diamaré"
  },
  {
    "code": "CM004002",
    "regionCode": "CM004",
    "en": "Logone-et-Chari",
    "fr": "Logone-et-Chari"
  },
  {
    "code": "CM004003",
    "regionCode": "CM004",
    "en": "Mayo-Danay",
    "fr": "Mayo-Danay"
  },
  {
    "code": "CM004004",
    "regionCode": "CM004",
    "en": "Mayo-Kani",
    "fr": "Mayo-Kani"
  },
  {
    "code": "CM004005",
    "regionCode": "CM004",
    "en": "Mayo-Sava",
    "fr": "Mayo-Sava"
  },
  {
    "code": "CM004006",
    "regionCode": "CM004",
    "en": "Mayo-Tsanaga",
    "fr": "Mayo-Tsanaga"
  },
  {
    "code": "CM005001",
    "regionCode": "CM005",
    "en": "Moungo",
    "fr": "Moungo"
  },
  {
    "code": "CM005002",
    "regionCode": "CM005",
    "en": "Nkam",
    "fr": "Nkam"
  },
  {
    "code": "CM005003",
    "regionCode": "CM005",
    "en": "Sanaga-Maritime",
    "fr": "Sanaga-Maritime"
  },
  {
    "code": "CM005004",
    "regionCode": "CM005",
    "en": "Wouri",
    "fr": "Wouri"
  },
  {
    "code": "CM006001",
    "regionCode": "CM006",
    "en": "Bénoué",
    "fr": "Bénoué"
  },
  {
    "code": "CM006002",
    "regionCode": "CM006",
    "en": "Faro",
    "fr": "Faro"
  },
  {
    "code": "CM006003",
    "regionCode": "CM006",
    "en": "Mayo-Louti",
    "fr": "Mayo-Louti"
  },
  {
    "code": "CM006004",
    "regionCode": "CM006",
    "en": "Mayo-Rey",
    "fr": "Mayo-Rey"
  },
  {
    "code": "CM007001",
    "regionCode": "CM007",
    "en": "Boyo",
    "fr": "Boyo"
  },
  {
    "code": "CM007002",
    "regionCode": "CM007",
    "en": "Bui",
    "fr": "Bui"
  },
  {
    "code": "CM007003",
    "regionCode": "CM007",
    "en": "Donga-Mantung",
    "fr": "Donga-Mantung"
  },
  {
    "code": "CM007004",
    "regionCode": "CM007",
    "en": "Menchum",
    "fr": "Menchum"
  },
  {
    "code": "CM007005",
    "regionCode": "CM007",
    "en": "Mezam",
    "fr": "Mezam"
  },
  {
    "code": "CM007006",
    "regionCode": "CM007",
    "en": "Momo",
    "fr": "Momo"
  },
  {
    "code": "CM007007",
    "regionCode": "CM007",
    "en": "Ngo-Ketunjia",
    "fr": "Ngo-Ketunjia"
  },
  {
    "code": "CM008001",
    "regionCode": "CM008",
    "en": "Bamboutos",
    "fr": "Bamboutos"
  },
  {
    "code": "CM008002",
    "regionCode": "CM008",
    "en": "Haut-Nkam",
    "fr": "Haut-Nkam"
  },
  {
    "code": "CM008003",
    "regionCode": "CM008",
    "en": "Hauts-Plateaux",
    "fr": "Hauts-Plateaux"
  },
  {
    "code": "CM008004",
    "regionCode": "CM008",
    "en": "Koung-Khi",
    "fr": "Koung-Khi"
  },
  {
    "code": "CM008005",
    "regionCode": "CM008",
    "en": "Menoua",
    "fr": "Menoua"
  },
  {
    "code": "CM008006",
    "regionCode": "CM008",
    "en": "Mifi",
    "fr": "Mifi"
  },
  {
    "code": "CM008007",
    "regionCode": "CM008",
    "en": "Ndé",
    "fr": "Ndé"
  },
  {
    "code": "CM008008",
    "regionCode": "CM008",
    "en": "Noun",
    "fr": "Noun"
  },
  {
    "code": "CM009001",
    "regionCode": "CM009",
    "en": "Dja-et-Lobo",
    "fr": "Dja-et-Lobo"
  },
  {
    "code": "CM009002",
    "regionCode": "CM009",
    "en": "Mvila",
    "fr": "Mvila"
  },
  {
    "code": "CM009003",
    "regionCode": "CM009",
    "en": "Océan",
    "fr": "Océan"
  },
  {
    "code": "CM009004",
    "regionCode": "CM009",
    "en": "Vallée-du-Ntem",
    "fr": "Vallée-du-Ntem"
  },
  {
    "code": "CM010001",
    "regionCode": "CM010",
    "en": "Fako",
    "fr": "Fako"
  },
  {
    "code": "CM010002",
    "regionCode": "CM010",
    "en": "Kupe-Manenguba",
    "fr": "Kupe-Manenguba"
  },
  {
    "code": "CM010003",
    "regionCode": "CM010",
    "en": "Lebialem",
    "fr": "Lebialem"
  },
  {
    "code": "CM010004",
    "regionCode": "CM010",
    "en": "Manyu",
    "fr": "Manyu"
  },
  {
    "code": "CM010005",
    "regionCode": "CM010",
    "en": "Meme",
    "fr": "Meme"
  },
  {
    "code": "CM010006",
    "regionCode": "CM010",
    "en": "Ndian",
    "fr": "Ndian"
  }
];
export const CAMEROON_LOCALITIES: CameroonLocality[] = [
  {
    "code": "CM001001001",
    "regionCode": "CM001",
    "subdivisionCode": "CM001001",
    "en": "Ngaoundal",
    "fr": "Ngaoundal"
  },
  {
    "code": "CM001001002",
    "regionCode": "CM001",
    "subdivisionCode": "CM001001",
    "en": "Tibati",
    "fr": "Tibati"
  },
  {
    "code": "CM001002001",
    "regionCode": "CM001",
    "subdivisionCode": "CM001002",
    "en": "Galim-Tignere",
    "fr": "Galim-Tignere"
  },
  {
    "code": "CM001002002",
    "regionCode": "CM001",
    "subdivisionCode": "CM001002",
    "en": "Kontcha",
    "fr": "Kontcha"
  },
  {
    "code": "CM001002003",
    "regionCode": "CM001",
    "subdivisionCode": "CM001002",
    "en": "Mayo-Baleo",
    "fr": "Mayo-Baleo"
  },
  {
    "code": "CM001002004",
    "regionCode": "CM001",
    "subdivisionCode": "CM001002",
    "en": "Tignere",
    "fr": "Tignere"
  },
  {
    "code": "CM001003001",
    "regionCode": "CM001",
    "subdivisionCode": "CM001003",
    "en": "Bankim",
    "fr": "Bankim"
  },
  {
    "code": "CM001003002",
    "regionCode": "CM001",
    "subdivisionCode": "CM001003",
    "en": "Banyo",
    "fr": "Banyo"
  },
  {
    "code": "CM001003003",
    "regionCode": "CM001",
    "subdivisionCode": "CM001003",
    "en": "Mayo-Darle",
    "fr": "Mayo-Darle"
  },
  {
    "code": "CM001004001",
    "regionCode": "CM001",
    "subdivisionCode": "CM001004",
    "en": "Dir",
    "fr": "Dir"
  },
  {
    "code": "CM001004002",
    "regionCode": "CM001",
    "subdivisionCode": "CM001004",
    "en": "Djohong",
    "fr": "Djohong"
  },
  {
    "code": "CM001004003",
    "regionCode": "CM001",
    "subdivisionCode": "CM001004",
    "en": "Meiganga",
    "fr": "Meiganga"
  },
  {
    "code": "CM001004004",
    "regionCode": "CM001",
    "subdivisionCode": "CM001004",
    "en": "Ngaoui",
    "fr": "Ngaoui"
  },
  {
    "code": "CM001005001",
    "regionCode": "CM001",
    "subdivisionCode": "CM001005",
    "en": "Belel",
    "fr": "Belel"
  },
  {
    "code": "CM001005002",
    "regionCode": "CM001",
    "subdivisionCode": "CM001005",
    "en": "Martap",
    "fr": "Martap"
  },
  {
    "code": "CM001005003",
    "regionCode": "CM001",
    "subdivisionCode": "CM001005",
    "en": "Mbe",
    "fr": "Mbe"
  },
  {
    "code": "CM001005004",
    "regionCode": "CM001",
    "subdivisionCode": "CM001005",
    "en": "Nganha",
    "fr": "Nganha"
  },
  {
    "code": "CM001005005",
    "regionCode": "CM001",
    "subdivisionCode": "CM001005",
    "en": "Ngaoundere 1er",
    "fr": "Ngaoundere 1er"
  },
  {
    "code": "CM001005006",
    "regionCode": "CM001",
    "subdivisionCode": "CM001005",
    "en": "Ngaoundere 2e",
    "fr": "Ngaoundere 2e"
  },
  {
    "code": "CM001005007",
    "regionCode": "CM001",
    "subdivisionCode": "CM001005",
    "en": "Ngaoundere 3e",
    "fr": "Ngaoundere 3e"
  },
  {
    "code": "CM001005008",
    "regionCode": "CM001",
    "subdivisionCode": "CM001005",
    "en": "Nyambaka",
    "fr": "Nyambaka"
  },
  {
    "code": "CM002001001",
    "regionCode": "CM002",
    "subdivisionCode": "CM002001",
    "en": "Bibey",
    "fr": "Bibey"
  },
  {
    "code": "CM002001002",
    "regionCode": "CM002",
    "subdivisionCode": "CM002001",
    "en": "Lembe Yezoum",
    "fr": "Lembe Yezoum"
  },
  {
    "code": "CM002001003",
    "regionCode": "CM002",
    "subdivisionCode": "CM002001",
    "en": "Mbandjock",
    "fr": "Mbandjock"
  },
  {
    "code": "CM002001004",
    "regionCode": "CM002",
    "subdivisionCode": "CM002001",
    "en": "Minta",
    "fr": "Minta"
  },
  {
    "code": "CM002001005",
    "regionCode": "CM002",
    "subdivisionCode": "CM002001",
    "en": "Nanga-Eboko",
    "fr": "Nanga-Eboko"
  },
  {
    "code": "CM002001006",
    "regionCode": "CM002",
    "subdivisionCode": "CM002001",
    "en": "Nkoteng",
    "fr": "Nkoteng"
  },
  {
    "code": "CM002001007",
    "regionCode": "CM002",
    "subdivisionCode": "CM002001",
    "en": "Nsem",
    "fr": "Nsem"
  },
  {
    "code": "CM002002001",
    "regionCode": "CM002",
    "subdivisionCode": "CM002002",
    "en": "Batchenga",
    "fr": "Batchenga"
  },
  {
    "code": "CM002002002",
    "regionCode": "CM002",
    "subdivisionCode": "CM002002",
    "en": "Ebebda",
    "fr": "Ebebda"
  },
  {
    "code": "CM002002003",
    "regionCode": "CM002",
    "subdivisionCode": "CM002002",
    "en": "Elig-Mfomo",
    "fr": "Elig-Mfomo"
  },
  {
    "code": "CM002002004",
    "regionCode": "CM002",
    "subdivisionCode": "CM002002",
    "en": "Evodoula",
    "fr": "Evodoula"
  },
  {
    "code": "CM002002005",
    "regionCode": "CM002",
    "subdivisionCode": "CM002002",
    "en": "Lobo",
    "fr": "Lobo"
  },
  {
    "code": "CM002002006",
    "regionCode": "CM002",
    "subdivisionCode": "CM002002",
    "en": "Monatele",
    "fr": "Monatele"
  },
  {
    "code": "CM002002007",
    "regionCode": "CM002",
    "subdivisionCode": "CM002002",
    "en": "Obala",
    "fr": "Obala"
  },
  {
    "code": "CM002002008",
    "regionCode": "CM002",
    "subdivisionCode": "CM002002",
    "en": "Okola",
    "fr": "Okola"
  },
  {
    "code": "CM002002009",
    "regionCode": "CM002",
    "subdivisionCode": "CM002002",
    "en": "Saa",
    "fr": "Saa"
  },
  {
    "code": "CM002003001",
    "regionCode": "CM002",
    "subdivisionCode": "CM002003",
    "en": "Bafia",
    "fr": "Bafia"
  },
  {
    "code": "CM002003002",
    "regionCode": "CM002",
    "subdivisionCode": "CM002003",
    "en": "Bokito",
    "fr": "Bokito"
  },
  {
    "code": "CM002003003",
    "regionCode": "CM002",
    "subdivisionCode": "CM002003",
    "en": "Deuk",
    "fr": "Deuk"
  },
  {
    "code": "CM002003004",
    "regionCode": "CM002",
    "subdivisionCode": "CM002003",
    "en": "Kiiki",
    "fr": "Kiiki"
  },
  {
    "code": "CM002003005",
    "regionCode": "CM002",
    "subdivisionCode": "CM002003",
    "en": "Kon Yambetta",
    "fr": "Kon Yambetta"
  },
  {
    "code": "CM002003006",
    "regionCode": "CM002",
    "subdivisionCode": "CM002003",
    "en": "Makenene",
    "fr": "Makenene"
  },
  {
    "code": "CM002003007",
    "regionCode": "CM002",
    "subdivisionCode": "CM002003",
    "en": "Ndikinimeki",
    "fr": "Ndikinimeki"
  },
  {
    "code": "CM002003008",
    "regionCode": "CM002",
    "subdivisionCode": "CM002003",
    "en": "Nitoukou",
    "fr": "Nitoukou"
  },
  {
    "code": "CM002003009",
    "regionCode": "CM002",
    "subdivisionCode": "CM002003",
    "en": "Ombessa",
    "fr": "Ombessa"
  },
  {
    "code": "CM002004001",
    "regionCode": "CM002",
    "subdivisionCode": "CM002004",
    "en": "Mbangassina",
    "fr": "Mbangassina"
  },
  {
    "code": "CM002004002",
    "regionCode": "CM002",
    "subdivisionCode": "CM002004",
    "en": "Ngambe-Tikar",
    "fr": "Ngambe-Tikar"
  },
  {
    "code": "CM002004003",
    "regionCode": "CM002",
    "subdivisionCode": "CM002004",
    "en": "Ngoro",
    "fr": "Ngoro"
  },
  {
    "code": "CM002004004",
    "regionCode": "CM002",
    "subdivisionCode": "CM002004",
    "en": "Ntui",
    "fr": "Ntui"
  },
  {
    "code": "CM002004005",
    "regionCode": "CM002",
    "subdivisionCode": "CM002004",
    "en": "Yoko",
    "fr": "Yoko"
  },
  {
    "code": "CM002005001",
    "regionCode": "CM002",
    "subdivisionCode": "CM002005",
    "en": "Afanloum",
    "fr": "Afanloum"
  },
  {
    "code": "CM002005002",
    "regionCode": "CM002",
    "subdivisionCode": "CM002005",
    "en": "Assamba",
    "fr": "Assamba"
  },
  {
    "code": "CM002005003",
    "regionCode": "CM002",
    "subdivisionCode": "CM002005",
    "en": "Awae",
    "fr": "Awae"
  },
  {
    "code": "CM002005004",
    "regionCode": "CM002",
    "subdivisionCode": "CM002005",
    "en": "Edzendouan",
    "fr": "Edzendouan"
  },
  {
    "code": "CM002005005",
    "regionCode": "CM002",
    "subdivisionCode": "CM002005",
    "en": "Esse",
    "fr": "Esse"
  },
  {
    "code": "CM002005006",
    "regionCode": "CM002",
    "subdivisionCode": "CM002005",
    "en": "Mfou",
    "fr": "Mfou"
  },
  {
    "code": "CM002005007",
    "regionCode": "CM002",
    "subdivisionCode": "CM002005",
    "en": "Nkolafamba",
    "fr": "Nkolafamba"
  },
  {
    "code": "CM002005008",
    "regionCode": "CM002",
    "subdivisionCode": "CM002005",
    "en": "Soa",
    "fr": "Soa"
  },
  {
    "code": "CM002006001",
    "regionCode": "CM002",
    "subdivisionCode": "CM002006",
    "en": "Akono",
    "fr": "Akono"
  },
  {
    "code": "CM002006002",
    "regionCode": "CM002",
    "subdivisionCode": "CM002006",
    "en": "Bikok",
    "fr": "Bikok"
  },
  {
    "code": "CM002006003",
    "regionCode": "CM002",
    "subdivisionCode": "CM002006",
    "en": "Mbankomo",
    "fr": "Mbankomo"
  },
  {
    "code": "CM002006004",
    "regionCode": "CM002",
    "subdivisionCode": "CM002006",
    "en": "Ngoumou",
    "fr": "Ngoumou"
  },
  {
    "code": "CM002007001",
    "regionCode": "CM002",
    "subdivisionCode": "CM002007",
    "en": "Yaounde 1er",
    "fr": "Yaounde 1er"
  },
  {
    "code": "CM002007002",
    "regionCode": "CM002",
    "subdivisionCode": "CM002007",
    "en": "Yaounde 2e",
    "fr": "Yaounde 2e"
  },
  {
    "code": "CM002007003",
    "regionCode": "CM002",
    "subdivisionCode": "CM002007",
    "en": "Yaounde 3e",
    "fr": "Yaounde 3e"
  },
  {
    "code": "CM002007004",
    "regionCode": "CM002",
    "subdivisionCode": "CM002007",
    "en": "Yaounde 4e",
    "fr": "Yaounde 4e"
  },
  {
    "code": "CM002007005",
    "regionCode": "CM002",
    "subdivisionCode": "CM002007",
    "en": "Yaounde 5e",
    "fr": "Yaounde 5e"
  },
  {
    "code": "CM002007006",
    "regionCode": "CM002",
    "subdivisionCode": "CM002007",
    "en": "Yaounde 6e",
    "fr": "Yaounde 6e"
  },
  {
    "code": "CM002007007",
    "regionCode": "CM002",
    "subdivisionCode": "CM002007",
    "en": "Yaounde 7e",
    "fr": "Yaounde 7e"
  },
  {
    "code": "CM002008001",
    "regionCode": "CM002",
    "subdivisionCode": "CM002008",
    "en": "Biyouha",
    "fr": "Biyouha"
  },
  {
    "code": "CM002008002",
    "regionCode": "CM002",
    "subdivisionCode": "CM002008",
    "en": "Bondjock",
    "fr": "Bondjock"
  },
  {
    "code": "CM002008003",
    "regionCode": "CM002",
    "subdivisionCode": "CM002008",
    "en": "Bot-Makak",
    "fr": "Bot-Makak"
  },
  {
    "code": "CM002008004",
    "regionCode": "CM002",
    "subdivisionCode": "CM002008",
    "en": "Dibang",
    "fr": "Dibang"
  },
  {
    "code": "CM002008005",
    "regionCode": "CM002",
    "subdivisionCode": "CM002008",
    "en": "Eseka",
    "fr": "Eseka"
  },
  {
    "code": "CM002008006",
    "regionCode": "CM002",
    "subdivisionCode": "CM002008",
    "en": "Makak",
    "fr": "Makak"
  },
  {
    "code": "CM002008007",
    "regionCode": "CM002",
    "subdivisionCode": "CM002008",
    "en": "Matomb",
    "fr": "Matomb"
  },
  {
    "code": "CM002008008",
    "regionCode": "CM002",
    "subdivisionCode": "CM002008",
    "en": "Messondo",
    "fr": "Messondo"
  },
  {
    "code": "CM002008009",
    "regionCode": "CM002",
    "subdivisionCode": "CM002008",
    "en": "Ngog-Mapubi",
    "fr": "Ngog-Mapubi"
  },
  {
    "code": "CM002008010",
    "regionCode": "CM002",
    "subdivisionCode": "CM002008",
    "en": "Nguibassal",
    "fr": "Nguibassal"
  },
  {
    "code": "CM002009001",
    "regionCode": "CM002",
    "subdivisionCode": "CM002009",
    "en": "Akonolinga",
    "fr": "Akonolinga"
  },
  {
    "code": "CM002009002",
    "regionCode": "CM002",
    "subdivisionCode": "CM002009",
    "en": "Ayos",
    "fr": "Ayos"
  },
  {
    "code": "CM002009003",
    "regionCode": "CM002",
    "subdivisionCode": "CM002009",
    "en": "Endom",
    "fr": "Endom"
  },
  {
    "code": "CM002009004",
    "regionCode": "CM002",
    "subdivisionCode": "CM002009",
    "en": "Mengang",
    "fr": "Mengang"
  },
  {
    "code": "CM002009005",
    "regionCode": "CM002",
    "subdivisionCode": "CM002009",
    "en": "Nyakokombo",
    "fr": "Nyakokombo"
  },
  {
    "code": "CM002010001",
    "regionCode": "CM002",
    "subdivisionCode": "CM002010",
    "en": "Akoeman",
    "fr": "Akoeman"
  },
  {
    "code": "CM002010002",
    "regionCode": "CM002",
    "subdivisionCode": "CM002010",
    "en": "Dzeng",
    "fr": "Dzeng"
  },
  {
    "code": "CM002010003",
    "regionCode": "CM002",
    "subdivisionCode": "CM002010",
    "en": "Mbalmayo",
    "fr": "Mbalmayo"
  },
  {
    "code": "CM002010004",
    "regionCode": "CM002",
    "subdivisionCode": "CM002010",
    "en": "Mengueme",
    "fr": "Mengueme"
  },
  {
    "code": "CM002010005",
    "regionCode": "CM002",
    "subdivisionCode": "CM002010",
    "en": "Ngomedzap",
    "fr": "Ngomedzap"
  },
  {
    "code": "CM002010006",
    "regionCode": "CM002",
    "subdivisionCode": "CM002010",
    "en": "Nkolmetet",
    "fr": "Nkolmetet"
  },
  {
    "code": "CM003001001",
    "regionCode": "CM003",
    "subdivisionCode": "CM003001",
    "en": "Gari Gombo",
    "fr": "Gari Gombo"
  },
  {
    "code": "CM003001002",
    "regionCode": "CM003",
    "subdivisionCode": "CM003001",
    "en": "Moloundou",
    "fr": "Moloundou"
  },
  {
    "code": "CM003001003",
    "regionCode": "CM003",
    "subdivisionCode": "CM003001",
    "en": "Salapoumbe",
    "fr": "Salapoumbe"
  },
  {
    "code": "CM003001004",
    "regionCode": "CM003",
    "subdivisionCode": "CM003001",
    "en": "Yokadouma",
    "fr": "Yokadouma"
  },
  {
    "code": "CM003002001",
    "regionCode": "CM003",
    "subdivisionCode": "CM003002",
    "en": "Abong-Mbang",
    "fr": "Abong-Mbang"
  },
  {
    "code": "CM003002002",
    "regionCode": "CM003",
    "subdivisionCode": "CM003002",
    "en": "Bebend",
    "fr": "Bebend"
  },
  {
    "code": "CM003002003",
    "regionCode": "CM003",
    "subdivisionCode": "CM003002",
    "en": "Dimako",
    "fr": "Dimako"
  },
  {
    "code": "CM003002004",
    "regionCode": "CM003",
    "subdivisionCode": "CM003002",
    "en": "Dja",
    "fr": "Dja"
  },
  {
    "code": "CM003002005",
    "regionCode": "CM003",
    "subdivisionCode": "CM003002",
    "en": "Doumaintang",
    "fr": "Doumaintang"
  },
  {
    "code": "CM003002006",
    "regionCode": "CM003",
    "subdivisionCode": "CM003002",
    "en": "Doume",
    "fr": "Doume"
  },
  {
    "code": "CM003002007",
    "regionCode": "CM003",
    "subdivisionCode": "CM003002",
    "en": "Lomie",
    "fr": "Lomie"
  },
  {
    "code": "CM003002008",
    "regionCode": "CM003",
    "subdivisionCode": "CM003002",
    "en": "Mboanz",
    "fr": "Mboanz"
  },
  {
    "code": "CM003002009",
    "regionCode": "CM003",
    "subdivisionCode": "CM003002",
    "en": "Mboma",
    "fr": "Mboma"
  },
  {
    "code": "CM003002010",
    "regionCode": "CM003",
    "subdivisionCode": "CM003002",
    "en": "Messamena",
    "fr": "Messamena"
  },
  {
    "code": "CM003002011",
    "regionCode": "CM003",
    "subdivisionCode": "CM003002",
    "en": "Messok",
    "fr": "Messok"
  },
  {
    "code": "CM003002012",
    "regionCode": "CM003",
    "subdivisionCode": "CM003002",
    "en": "Ngoyla",
    "fr": "Ngoyla"
  },
  {
    "code": "CM003002013",
    "regionCode": "CM003",
    "subdivisionCode": "CM003002",
    "en": "Nguelemendouka",
    "fr": "Nguelemendouka"
  },
  {
    "code": "CM003002014",
    "regionCode": "CM003",
    "subdivisionCode": "CM003002",
    "en": "Somalomo",
    "fr": "Somalomo"
  },
  {
    "code": "CM003003001",
    "regionCode": "CM003",
    "subdivisionCode": "CM003003",
    "en": "Batouri",
    "fr": "Batouri"
  },
  {
    "code": "CM003003002",
    "regionCode": "CM003",
    "subdivisionCode": "CM003003",
    "en": "Bombe",
    "fr": "Bombe"
  },
  {
    "code": "CM003003003",
    "regionCode": "CM003",
    "subdivisionCode": "CM003003",
    "en": "Kette",
    "fr": "Kette"
  },
  {
    "code": "CM003003004",
    "regionCode": "CM003",
    "subdivisionCode": "CM003003",
    "en": "Mbang",
    "fr": "Mbang"
  },
  {
    "code": "CM003003005",
    "regionCode": "CM003",
    "subdivisionCode": "CM003003",
    "en": "Mbotoro",
    "fr": "Mbotoro"
  },
  {
    "code": "CM003003006",
    "regionCode": "CM003",
    "subdivisionCode": "CM003003",
    "en": "Ndelele",
    "fr": "Ndelele"
  },
  {
    "code": "CM003003007",
    "regionCode": "CM003",
    "subdivisionCode": "CM003003",
    "en": "Ndem Nam",
    "fr": "Ndem Nam"
  },
  {
    "code": "CM003004001",
    "regionCode": "CM003",
    "subdivisionCode": "CM003004",
    "en": "Belabo",
    "fr": "Belabo"
  },
  {
    "code": "CM003004002",
    "regionCode": "CM003",
    "subdivisionCode": "CM003004",
    "en": "Bertoua 1er",
    "fr": "Bertoua 1er"
  },
  {
    "code": "CM003004003",
    "regionCode": "CM003",
    "subdivisionCode": "CM003004",
    "en": "Bertoua 2e",
    "fr": "Bertoua 2e"
  },
  {
    "code": "CM003004004",
    "regionCode": "CM003",
    "subdivisionCode": "CM003004",
    "en": "Betare-Oya",
    "fr": "Betare-Oya"
  },
  {
    "code": "CM003004005",
    "regionCode": "CM003",
    "subdivisionCode": "CM003004",
    "en": "Diang",
    "fr": "Diang"
  },
  {
    "code": "CM003004006",
    "regionCode": "CM003",
    "subdivisionCode": "CM003004",
    "en": "Garoua-Boulai",
    "fr": "Garoua-Boulai"
  },
  {
    "code": "CM003004007",
    "regionCode": "CM003",
    "subdivisionCode": "CM003004",
    "en": "Mandjou",
    "fr": "Mandjou"
  },
  {
    "code": "CM003004008",
    "regionCode": "CM003",
    "subdivisionCode": "CM003004",
    "en": "Ngoura",
    "fr": "Ngoura"
  },
  {
    "code": "CM004001001",
    "regionCode": "CM004",
    "subdivisionCode": "CM004001",
    "en": "Bogo",
    "fr": "Bogo"
  },
  {
    "code": "CM004001002",
    "regionCode": "CM004",
    "subdivisionCode": "CM004001",
    "en": "Dargala",
    "fr": "Dargala"
  },
  {
    "code": "CM004001003",
    "regionCode": "CM004",
    "subdivisionCode": "CM004001",
    "en": "Gazawa",
    "fr": "Gazawa"
  },
  {
    "code": "CM004001004",
    "regionCode": "CM004",
    "subdivisionCode": "CM004001",
    "en": "Maroua 1er",
    "fr": "Maroua 1er"
  },
  {
    "code": "CM004001005",
    "regionCode": "CM004",
    "subdivisionCode": "CM004001",
    "en": "Maroua 2e",
    "fr": "Maroua 2e"
  },
  {
    "code": "CM004001006",
    "regionCode": "CM004",
    "subdivisionCode": "CM004001",
    "en": "Maroua 3e",
    "fr": "Maroua 3e"
  },
  {
    "code": "CM004001007",
    "regionCode": "CM004",
    "subdivisionCode": "CM004001",
    "en": "Meri",
    "fr": "Meri"
  },
  {
    "code": "CM004001008",
    "regionCode": "CM004",
    "subdivisionCode": "CM004001",
    "en": "Ndoukoula",
    "fr": "Ndoukoula"
  },
  {
    "code": "CM004001009",
    "regionCode": "CM004",
    "subdivisionCode": "CM004001",
    "en": "Pette",
    "fr": "Pette"
  },
  {
    "code": "CM004002001",
    "regionCode": "CM004",
    "subdivisionCode": "CM004002",
    "en": "Blangoua",
    "fr": "Blangoua"
  },
  {
    "code": "CM004002002",
    "regionCode": "CM004",
    "subdivisionCode": "CM004002",
    "en": "Darak",
    "fr": "Darak"
  },
  {
    "code": "CM004002003",
    "regionCode": "CM004",
    "subdivisionCode": "CM004002",
    "en": "Fotokol",
    "fr": "Fotokol"
  },
  {
    "code": "CM004002004",
    "regionCode": "CM004",
    "subdivisionCode": "CM004002",
    "en": "Goulfey",
    "fr": "Goulfey"
  },
  {
    "code": "CM004002005",
    "regionCode": "CM004",
    "subdivisionCode": "CM004002",
    "en": "Hile-Alifa",
    "fr": "Hile-Alifa"
  },
  {
    "code": "CM004002006",
    "regionCode": "CM004",
    "subdivisionCode": "CM004002",
    "en": "Kousseri",
    "fr": "Kousseri"
  },
  {
    "code": "CM004002007",
    "regionCode": "CM004",
    "subdivisionCode": "CM004002",
    "en": "Logone-Birni",
    "fr": "Logone-Birni"
  },
  {
    "code": "CM004002008",
    "regionCode": "CM004",
    "subdivisionCode": "CM004002",
    "en": "Makary",
    "fr": "Makary"
  },
  {
    "code": "CM004002009",
    "regionCode": "CM004",
    "subdivisionCode": "CM004002",
    "en": "Waza",
    "fr": "Waza"
  },
  {
    "code": "CM004002010",
    "regionCode": "CM004",
    "subdivisionCode": "CM004002",
    "en": "Zina",
    "fr": "Zina"
  },
  {
    "code": "CM004003001",
    "regionCode": "CM004",
    "subdivisionCode": "CM004003",
    "en": "Datcheka",
    "fr": "Datcheka"
  },
  {
    "code": "CM004003002",
    "regionCode": "CM004",
    "subdivisionCode": "CM004003",
    "en": "Gobo",
    "fr": "Gobo"
  },
  {
    "code": "CM004003003",
    "regionCode": "CM004",
    "subdivisionCode": "CM004003",
    "en": "Guere",
    "fr": "Guere"
  },
  {
    "code": "CM004003004",
    "regionCode": "CM004",
    "subdivisionCode": "CM004003",
    "en": "Kai-Kai",
    "fr": "Kai-Kai"
  },
  {
    "code": "CM004003005",
    "regionCode": "CM004",
    "subdivisionCode": "CM004003",
    "en": "Kalfou",
    "fr": "Kalfou"
  },
  {
    "code": "CM004003006",
    "regionCode": "CM004",
    "subdivisionCode": "CM004003",
    "en": "Kar-Hay",
    "fr": "Kar-Hay"
  },
  {
    "code": "CM004003007",
    "regionCode": "CM004",
    "subdivisionCode": "CM004003",
    "en": "Maga",
    "fr": "Maga"
  },
  {
    "code": "CM004003008",
    "regionCode": "CM004",
    "subdivisionCode": "CM004003",
    "en": "Tchatibali",
    "fr": "Tchatibali"
  },
  {
    "code": "CM004003009",
    "regionCode": "CM004",
    "subdivisionCode": "CM004003",
    "en": "Vele",
    "fr": "Vele"
  },
  {
    "code": "CM004003010",
    "regionCode": "CM004",
    "subdivisionCode": "CM004003",
    "en": "Wina",
    "fr": "Wina"
  },
  {
    "code": "CM004003011",
    "regionCode": "CM004",
    "subdivisionCode": "CM004003",
    "en": "Yagoua",
    "fr": "Yagoua"
  },
  {
    "code": "CM004004001",
    "regionCode": "CM004",
    "subdivisionCode": "CM004004",
    "en": "Guidiguis",
    "fr": "Guidiguis"
  },
  {
    "code": "CM004004002",
    "regionCode": "CM004",
    "subdivisionCode": "CM004004",
    "en": "Kaele",
    "fr": "Kaele"
  },
  {
    "code": "CM004004003",
    "regionCode": "CM004",
    "subdivisionCode": "CM004004",
    "en": "Mindif",
    "fr": "Mindif"
  },
  {
    "code": "CM004004004",
    "regionCode": "CM004",
    "subdivisionCode": "CM004004",
    "en": "Moulvoudaye",
    "fr": "Moulvoudaye"
  },
  {
    "code": "CM004004005",
    "regionCode": "CM004",
    "subdivisionCode": "CM004004",
    "en": "Moutourwa",
    "fr": "Moutourwa"
  },
  {
    "code": "CM004004006",
    "regionCode": "CM004",
    "subdivisionCode": "CM004004",
    "en": "Porhi",
    "fr": "Porhi"
  },
  {
    "code": "CM004004007",
    "regionCode": "CM004",
    "subdivisionCode": "CM004004",
    "en": "Taibong",
    "fr": "Taibong"
  },
  {
    "code": "CM004005001",
    "regionCode": "CM004",
    "subdivisionCode": "CM004005",
    "en": "Kolofata",
    "fr": "Kolofata"
  },
  {
    "code": "CM004005002",
    "regionCode": "CM004",
    "subdivisionCode": "CM004005",
    "en": "Mora",
    "fr": "Mora"
  },
  {
    "code": "CM004005003",
    "regionCode": "CM004",
    "subdivisionCode": "CM004005",
    "en": "Tokombere",
    "fr": "Tokombere"
  },
  {
    "code": "CM004006001",
    "regionCode": "CM004",
    "subdivisionCode": "CM004006",
    "en": "Bourrha",
    "fr": "Bourrha"
  },
  {
    "code": "CM004006002",
    "regionCode": "CM004",
    "subdivisionCode": "CM004006",
    "en": "Hina",
    "fr": "Hina"
  },
  {
    "code": "CM004006003",
    "regionCode": "CM004",
    "subdivisionCode": "CM004006",
    "en": "Koza",
    "fr": "Koza"
  },
  {
    "code": "CM004006004",
    "regionCode": "CM004",
    "subdivisionCode": "CM004006",
    "en": "Mayo-Moskota",
    "fr": "Mayo-Moskota"
  },
  {
    "code": "CM004006005",
    "regionCode": "CM004",
    "subdivisionCode": "CM004006",
    "en": "Mogode",
    "fr": "Mogode"
  },
  {
    "code": "CM004006006",
    "regionCode": "CM004",
    "subdivisionCode": "CM004006",
    "en": "Mokolo",
    "fr": "Mokolo"
  },
  {
    "code": "CM004006007",
    "regionCode": "CM004",
    "subdivisionCode": "CM004006",
    "en": "Soulede-Roua",
    "fr": "Soulede-Roua"
  },
  {
    "code": "CM005001001",
    "regionCode": "CM005",
    "subdivisionCode": "CM005001",
    "en": "Bare-Bakem",
    "fr": "Bare-Bakem"
  },
  {
    "code": "CM005001002",
    "regionCode": "CM005",
    "subdivisionCode": "CM005001",
    "en": "Dibombari",
    "fr": "Dibombari"
  },
  {
    "code": "CM005001003",
    "regionCode": "CM005",
    "subdivisionCode": "CM005001",
    "en": "Fiko",
    "fr": "Fiko"
  },
  {
    "code": "CM005001004",
    "regionCode": "CM005",
    "subdivisionCode": "CM005001",
    "en": "Loum",
    "fr": "Loum"
  },
  {
    "code": "CM005001005",
    "regionCode": "CM005",
    "subdivisionCode": "CM005001",
    "en": "Manjo",
    "fr": "Manjo"
  },
  {
    "code": "CM005001006",
    "regionCode": "CM005",
    "subdivisionCode": "CM005001",
    "en": "Mbanga",
    "fr": "Mbanga"
  },
  {
    "code": "CM005001007",
    "regionCode": "CM005",
    "subdivisionCode": "CM005001",
    "en": "Melong",
    "fr": "Melong"
  },
  {
    "code": "CM005001008",
    "regionCode": "CM005",
    "subdivisionCode": "CM005001",
    "en": "Mombo",
    "fr": "Mombo"
  },
  {
    "code": "CM005001009",
    "regionCode": "CM005",
    "subdivisionCode": "CM005001",
    "en": "Njombe-Penja",
    "fr": "Njombe-Penja"
  },
  {
    "code": "CM005001010",
    "regionCode": "CM005",
    "subdivisionCode": "CM005001",
    "en": "Nkongsamba 1er",
    "fr": "Nkongsamba 1er"
  },
  {
    "code": "CM005001011",
    "regionCode": "CM005",
    "subdivisionCode": "CM005001",
    "en": "Nkongsamba 2e",
    "fr": "Nkongsamba 2e"
  },
  {
    "code": "CM005001012",
    "regionCode": "CM005",
    "subdivisionCode": "CM005001",
    "en": "Nkongsamba 3e",
    "fr": "Nkongsamba 3e"
  },
  {
    "code": "CM005001013",
    "regionCode": "CM005",
    "subdivisionCode": "CM005001",
    "en": "Nlonako",
    "fr": "Nlonako"
  },
  {
    "code": "CM005002001",
    "regionCode": "CM005",
    "subdivisionCode": "CM005002",
    "en": "Nkondjock",
    "fr": "Nkondjock"
  },
  {
    "code": "CM005002002",
    "regionCode": "CM005",
    "subdivisionCode": "CM005002",
    "en": "Nord-Makombe",
    "fr": "Nord-Makombe"
  },
  {
    "code": "CM005002003",
    "regionCode": "CM005",
    "subdivisionCode": "CM005002",
    "en": "Yabassi",
    "fr": "Yabassi"
  },
  {
    "code": "CM005002004",
    "regionCode": "CM005",
    "subdivisionCode": "CM005002",
    "en": "Yingui",
    "fr": "Yingui"
  },
  {
    "code": "CM005003001",
    "regionCode": "CM005",
    "subdivisionCode": "CM005003",
    "en": "Dibamba",
    "fr": "Dibamba"
  },
  {
    "code": "CM005003002",
    "regionCode": "CM005",
    "subdivisionCode": "CM005003",
    "en": "Dizangue",
    "fr": "Dizangue"
  },
  {
    "code": "CM005003003",
    "regionCode": "CM005",
    "subdivisionCode": "CM005003",
    "en": "Edea 1er",
    "fr": "Edea 1er"
  },
  {
    "code": "CM005003004",
    "regionCode": "CM005",
    "subdivisionCode": "CM005003",
    "en": "Edea 2e",
    "fr": "Edea 2e"
  },
  {
    "code": "CM005003005",
    "regionCode": "CM005",
    "subdivisionCode": "CM005003",
    "en": "Massock-Songloulou",
    "fr": "Massock-Songloulou"
  },
  {
    "code": "CM005003006",
    "regionCode": "CM005",
    "subdivisionCode": "CM005003",
    "en": "Mouanko",
    "fr": "Mouanko"
  },
  {
    "code": "CM005003007",
    "regionCode": "CM005",
    "subdivisionCode": "CM005003",
    "en": "Ndom",
    "fr": "Ndom"
  },
  {
    "code": "CM005003008",
    "regionCode": "CM005",
    "subdivisionCode": "CM005003",
    "en": "Ngambe",
    "fr": "Ngambe"
  },
  {
    "code": "CM005003009",
    "regionCode": "CM005",
    "subdivisionCode": "CM005003",
    "en": "Ngwei",
    "fr": "Ngwei"
  },
  {
    "code": "CM005003010",
    "regionCode": "CM005",
    "subdivisionCode": "CM005003",
    "en": "Nyanon",
    "fr": "Nyanon"
  },
  {
    "code": "CM005003011",
    "regionCode": "CM005",
    "subdivisionCode": "CM005003",
    "en": "Pouma",
    "fr": "Pouma"
  },
  {
    "code": "CM005004001",
    "regionCode": "CM005",
    "subdivisionCode": "CM005004",
    "en": "Douala 1er",
    "fr": "Douala 1er"
  },
  {
    "code": "CM005004002",
    "regionCode": "CM005",
    "subdivisionCode": "CM005004",
    "en": "Douala 2e",
    "fr": "Douala 2e"
  },
  {
    "code": "CM005004003",
    "regionCode": "CM005",
    "subdivisionCode": "CM005004",
    "en": "Douala 3e",
    "fr": "Douala 3e"
  },
  {
    "code": "CM005004004",
    "regionCode": "CM005",
    "subdivisionCode": "CM005004",
    "en": "Douala 4e",
    "fr": "Douala 4e"
  },
  {
    "code": "CM005004005",
    "regionCode": "CM005",
    "subdivisionCode": "CM005004",
    "en": "Douala 5e",
    "fr": "Douala 5e"
  },
  {
    "code": "CM005004006",
    "regionCode": "CM005",
    "subdivisionCode": "CM005004",
    "en": "Douala 6e",
    "fr": "Douala 6e"
  },
  {
    "code": "CM006001001",
    "regionCode": "CM006",
    "subdivisionCode": "CM006001",
    "en": "Bascheo",
    "fr": "Bascheo"
  },
  {
    "code": "CM006001002",
    "regionCode": "CM006",
    "subdivisionCode": "CM006001",
    "en": "Bibemi",
    "fr": "Bibemi"
  },
  {
    "code": "CM006001003",
    "regionCode": "CM006",
    "subdivisionCode": "CM006001",
    "en": "Dembo",
    "fr": "Dembo"
  },
  {
    "code": "CM006001004",
    "regionCode": "CM006",
    "subdivisionCode": "CM006001",
    "en": "Demsa",
    "fr": "Demsa"
  },
  {
    "code": "CM006001005",
    "regionCode": "CM006",
    "subdivisionCode": "CM006001",
    "en": "Garoua 1er",
    "fr": "Garoua 1er"
  },
  {
    "code": "CM006001006",
    "regionCode": "CM006",
    "subdivisionCode": "CM006001",
    "en": "Garoua 2e",
    "fr": "Garoua 2e"
  },
  {
    "code": "CM006001007",
    "regionCode": "CM006",
    "subdivisionCode": "CM006001",
    "en": "Garoua 3e",
    "fr": "Garoua 3e"
  },
  {
    "code": "CM006001008",
    "regionCode": "CM006",
    "subdivisionCode": "CM006001",
    "en": "Lagdo",
    "fr": "Lagdo"
  },
  {
    "code": "CM006001009",
    "regionCode": "CM006",
    "subdivisionCode": "CM006001",
    "en": "Mayo-Hourna",
    "fr": "Mayo-Hourna"
  },
  {
    "code": "CM006001010",
    "regionCode": "CM006",
    "subdivisionCode": "CM006001",
    "en": "Pitoa",
    "fr": "Pitoa"
  },
  {
    "code": "CM006001011",
    "regionCode": "CM006",
    "subdivisionCode": "CM006001",
    "en": "Tcheboa",
    "fr": "Tcheboa"
  },
  {
    "code": "CM006001012",
    "regionCode": "CM006",
    "subdivisionCode": "CM006001",
    "en": "Touroua",
    "fr": "Touroua"
  },
  {
    "code": "CM006002001",
    "regionCode": "CM006",
    "subdivisionCode": "CM006002",
    "en": "Beka",
    "fr": "Beka"
  },
  {
    "code": "CM006002002",
    "regionCode": "CM006",
    "subdivisionCode": "CM006002",
    "en": "Poli",
    "fr": "Poli"
  },
  {
    "code": "CM006003001",
    "regionCode": "CM006",
    "subdivisionCode": "CM006003",
    "en": "Figuil",
    "fr": "Figuil"
  },
  {
    "code": "CM006003002",
    "regionCode": "CM006",
    "subdivisionCode": "CM006003",
    "en": "Guider",
    "fr": "Guider"
  },
  {
    "code": "CM006003003",
    "regionCode": "CM006",
    "subdivisionCode": "CM006003",
    "en": "Mayo-Oulo",
    "fr": "Mayo-Oulo"
  },
  {
    "code": "CM006004001",
    "regionCode": "CM006",
    "subdivisionCode": "CM006004",
    "en": "Madingring",
    "fr": "Madingring"
  },
  {
    "code": "CM006004002",
    "regionCode": "CM006",
    "subdivisionCode": "CM006004",
    "en": "Rey-Bouba",
    "fr": "Rey-Bouba"
  },
  {
    "code": "CM006004003",
    "regionCode": "CM006",
    "subdivisionCode": "CM006004",
    "en": "Tchollire",
    "fr": "Tchollire"
  },
  {
    "code": "CM006004004",
    "regionCode": "CM006",
    "subdivisionCode": "CM006004",
    "en": "Touboro",
    "fr": "Touboro"
  },
  {
    "code": "CM007001001",
    "regionCode": "CM007",
    "subdivisionCode": "CM007001",
    "en": "Belo",
    "fr": "Belo"
  },
  {
    "code": "CM007001002",
    "regionCode": "CM007",
    "subdivisionCode": "CM007001",
    "en": "Bum",
    "fr": "Bum"
  },
  {
    "code": "CM007001003",
    "regionCode": "CM007",
    "subdivisionCode": "CM007001",
    "en": "Fundong",
    "fr": "Fundong"
  },
  {
    "code": "CM007001004",
    "regionCode": "CM007",
    "subdivisionCode": "CM007001",
    "en": "Njinikom",
    "fr": "Njinikom"
  },
  {
    "code": "CM007002001",
    "regionCode": "CM007",
    "subdivisionCode": "CM007002",
    "en": "Jakiri",
    "fr": "Jakiri"
  },
  {
    "code": "CM007002002",
    "regionCode": "CM007",
    "subdivisionCode": "CM007002",
    "en": "Kumbo",
    "fr": "Kumbo"
  },
  {
    "code": "CM007002003",
    "regionCode": "CM007",
    "subdivisionCode": "CM007002",
    "en": "Mbven",
    "fr": "Mbven"
  },
  {
    "code": "CM007002004",
    "regionCode": "CM007",
    "subdivisionCode": "CM007002",
    "en": "Nkum",
    "fr": "Nkum"
  },
  {
    "code": "CM007002005",
    "regionCode": "CM007",
    "subdivisionCode": "CM007002",
    "en": "Noni",
    "fr": "Noni"
  },
  {
    "code": "CM007002006",
    "regionCode": "CM007",
    "subdivisionCode": "CM007002",
    "en": "Oku",
    "fr": "Oku"
  },
  {
    "code": "CM007003001",
    "regionCode": "CM007",
    "subdivisionCode": "CM007003",
    "en": "Ako",
    "fr": "Ako"
  },
  {
    "code": "CM007003002",
    "regionCode": "CM007",
    "subdivisionCode": "CM007003",
    "en": "Misaje",
    "fr": "Misaje"
  },
  {
    "code": "CM007003003",
    "regionCode": "CM007",
    "subdivisionCode": "CM007003",
    "en": "Ndu",
    "fr": "Ndu"
  },
  {
    "code": "CM007003004",
    "regionCode": "CM007",
    "subdivisionCode": "CM007003",
    "en": "Nkambe",
    "fr": "Nkambe"
  },
  {
    "code": "CM007003005",
    "regionCode": "CM007",
    "subdivisionCode": "CM007003",
    "en": "Nwa",
    "fr": "Nwa"
  },
  {
    "code": "CM007004001",
    "regionCode": "CM007",
    "subdivisionCode": "CM007004",
    "en": "Fungom",
    "fr": "Fungom"
  },
  {
    "code": "CM007004002",
    "regionCode": "CM007",
    "subdivisionCode": "CM007004",
    "en": "Furu-Awa",
    "fr": "Furu-Awa"
  },
  {
    "code": "CM007004003",
    "regionCode": "CM007",
    "subdivisionCode": "CM007004",
    "en": "Menchum-Valley",
    "fr": "Menchum-Valley"
  },
  {
    "code": "CM007004004",
    "regionCode": "CM007",
    "subdivisionCode": "CM007004",
    "en": "Wum",
    "fr": "Wum"
  },
  {
    "code": "CM007005001",
    "regionCode": "CM007",
    "subdivisionCode": "CM007005",
    "en": "Bafut",
    "fr": "Bafut"
  },
  {
    "code": "CM007005002",
    "regionCode": "CM007",
    "subdivisionCode": "CM007005",
    "en": "Bali",
    "fr": "Bali"
  },
  {
    "code": "CM007005003",
    "regionCode": "CM007",
    "subdivisionCode": "CM007005",
    "en": "Bamenda 1st",
    "fr": "Bamenda 1st"
  },
  {
    "code": "CM007005004",
    "regionCode": "CM007",
    "subdivisionCode": "CM007005",
    "en": "Bamenda 2nd",
    "fr": "Bamenda 2nd"
  },
  {
    "code": "CM007005005",
    "regionCode": "CM007",
    "subdivisionCode": "CM007005",
    "en": "Bamenda 3rd",
    "fr": "Bamenda 3rd"
  },
  {
    "code": "CM007005006",
    "regionCode": "CM007",
    "subdivisionCode": "CM007005",
    "en": "Santa",
    "fr": "Santa"
  },
  {
    "code": "CM007005007",
    "regionCode": "CM007",
    "subdivisionCode": "CM007005",
    "en": "Tubah",
    "fr": "Tubah"
  },
  {
    "code": "CM007006001",
    "regionCode": "CM007",
    "subdivisionCode": "CM007006",
    "en": "Batibo",
    "fr": "Batibo"
  },
  {
    "code": "CM007006002",
    "regionCode": "CM007",
    "subdivisionCode": "CM007006",
    "en": "Mbengwi",
    "fr": "Mbengwi"
  },
  {
    "code": "CM007006003",
    "regionCode": "CM007",
    "subdivisionCode": "CM007006",
    "en": "Ngie",
    "fr": "Ngie"
  },
  {
    "code": "CM007006004",
    "regionCode": "CM007",
    "subdivisionCode": "CM007006",
    "en": "Njikwa",
    "fr": "Njikwa"
  },
  {
    "code": "CM007006005",
    "regionCode": "CM007",
    "subdivisionCode": "CM007006",
    "en": "Widikum",
    "fr": "Widikum"
  },
  {
    "code": "CM007007001",
    "regionCode": "CM007",
    "subdivisionCode": "CM007007",
    "en": "Babessi",
    "fr": "Babessi"
  },
  {
    "code": "CM007007002",
    "regionCode": "CM007",
    "subdivisionCode": "CM007007",
    "en": "Balikumbat",
    "fr": "Balikumbat"
  },
  {
    "code": "CM007007003",
    "regionCode": "CM007",
    "subdivisionCode": "CM007007",
    "en": "Ndop",
    "fr": "Ndop"
  },
  {
    "code": "CM008001001",
    "regionCode": "CM008",
    "subdivisionCode": "CM008001",
    "en": "Babadjou",
    "fr": "Babadjou"
  },
  {
    "code": "CM008001002",
    "regionCode": "CM008",
    "subdivisionCode": "CM008001",
    "en": "Batcham",
    "fr": "Batcham"
  },
  {
    "code": "CM008001003",
    "regionCode": "CM008",
    "subdivisionCode": "CM008001",
    "en": "Galim",
    "fr": "Galim"
  },
  {
    "code": "CM008001004",
    "regionCode": "CM008",
    "subdivisionCode": "CM008001",
    "en": "Mbouda",
    "fr": "Mbouda"
  },
  {
    "code": "CM008002001",
    "regionCode": "CM008",
    "subdivisionCode": "CM008002",
    "en": "Bafang",
    "fr": "Bafang"
  },
  {
    "code": "CM008002002",
    "regionCode": "CM008",
    "subdivisionCode": "CM008002",
    "en": "Bakou",
    "fr": "Bakou"
  },
  {
    "code": "CM008002003",
    "regionCode": "CM008",
    "subdivisionCode": "CM008002",
    "en": "Bana",
    "fr": "Bana"
  },
  {
    "code": "CM008002004",
    "regionCode": "CM008",
    "subdivisionCode": "CM008002",
    "en": "Bandja",
    "fr": "Bandja"
  },
  {
    "code": "CM008002005",
    "regionCode": "CM008",
    "subdivisionCode": "CM008002",
    "en": "Banka",
    "fr": "Banka"
  },
  {
    "code": "CM008002006",
    "regionCode": "CM008",
    "subdivisionCode": "CM008002",
    "en": "Banwa",
    "fr": "Banwa"
  },
  {
    "code": "CM008002007",
    "regionCode": "CM008",
    "subdivisionCode": "CM008002",
    "en": "Kekem",
    "fr": "Kekem"
  },
  {
    "code": "CM008003001",
    "regionCode": "CM008",
    "subdivisionCode": "CM008003",
    "en": "Baham",
    "fr": "Baham"
  },
  {
    "code": "CM008003002",
    "regionCode": "CM008",
    "subdivisionCode": "CM008003",
    "en": "Bamendjou",
    "fr": "Bamendjou"
  },
  {
    "code": "CM008003003",
    "regionCode": "CM008",
    "subdivisionCode": "CM008003",
    "en": "Bangou",
    "fr": "Bangou"
  },
  {
    "code": "CM008003004",
    "regionCode": "CM008",
    "subdivisionCode": "CM008003",
    "en": "Batie",
    "fr": "Batie"
  },
  {
    "code": "CM008004001",
    "regionCode": "CM008",
    "subdivisionCode": "CM008004",
    "en": "Bayangam",
    "fr": "Bayangam"
  },
  {
    "code": "CM008004002",
    "regionCode": "CM008",
    "subdivisionCode": "CM008004",
    "en": "Djebem",
    "fr": "Djebem"
  },
  {
    "code": "CM008004003",
    "regionCode": "CM008",
    "subdivisionCode": "CM008004",
    "en": "Poumougne",
    "fr": "Poumougne"
  },
  {
    "code": "CM008005001",
    "regionCode": "CM008",
    "subdivisionCode": "CM008005",
    "en": "Dschang",
    "fr": "Dschang"
  },
  {
    "code": "CM008005002",
    "regionCode": "CM008",
    "subdivisionCode": "CM008005",
    "en": "Fokoue",
    "fr": "Fokoue"
  },
  {
    "code": "CM008005003",
    "regionCode": "CM008",
    "subdivisionCode": "CM008005",
    "en": "Fongo-Tongo",
    "fr": "Fongo-Tongo"
  },
  {
    "code": "CM008005004",
    "regionCode": "CM008",
    "subdivisionCode": "CM008005",
    "en": "Nkong-Ni",
    "fr": "Nkong-Ni"
  },
  {
    "code": "CM008005005",
    "regionCode": "CM008",
    "subdivisionCode": "CM008005",
    "en": "Penka-Michel",
    "fr": "Penka-Michel"
  },
  {
    "code": "CM008005006",
    "regionCode": "CM008",
    "subdivisionCode": "CM008005",
    "en": "Santchou",
    "fr": "Santchou"
  },
  {
    "code": "CM008006001",
    "regionCode": "CM008",
    "subdivisionCode": "CM008006",
    "en": "Bafoussam 1er",
    "fr": "Bafoussam 1er"
  },
  {
    "code": "CM008006002",
    "regionCode": "CM008",
    "subdivisionCode": "CM008006",
    "en": "Bafoussam 2e",
    "fr": "Bafoussam 2e"
  },
  {
    "code": "CM008006003",
    "regionCode": "CM008",
    "subdivisionCode": "CM008006",
    "en": "Bafoussam 3e",
    "fr": "Bafoussam 3e"
  },
  {
    "code": "CM008007001",
    "regionCode": "CM008",
    "subdivisionCode": "CM008007",
    "en": "Bangangte",
    "fr": "Bangangte"
  },
  {
    "code": "CM008007002",
    "regionCode": "CM008",
    "subdivisionCode": "CM008007",
    "en": "Bassamba",
    "fr": "Bassamba"
  },
  {
    "code": "CM008007003",
    "regionCode": "CM008",
    "subdivisionCode": "CM008007",
    "en": "Bazou",
    "fr": "Bazou"
  },
  {
    "code": "CM008007004",
    "regionCode": "CM008",
    "subdivisionCode": "CM008007",
    "en": "Tonga",
    "fr": "Tonga"
  },
  {
    "code": "CM008008001",
    "regionCode": "CM008",
    "subdivisionCode": "CM008008",
    "en": "Bangourain",
    "fr": "Bangourain"
  },
  {
    "code": "CM008008002",
    "regionCode": "CM008",
    "subdivisionCode": "CM008008",
    "en": "Foumban",
    "fr": "Foumban"
  },
  {
    "code": "CM008008003",
    "regionCode": "CM008",
    "subdivisionCode": "CM008008",
    "en": "Foumbot",
    "fr": "Foumbot"
  },
  {
    "code": "CM008008004",
    "regionCode": "CM008",
    "subdivisionCode": "CM008008",
    "en": "Kouoptamo",
    "fr": "Kouoptamo"
  },
  {
    "code": "CM008008005",
    "regionCode": "CM008",
    "subdivisionCode": "CM008008",
    "en": "Koutaba",
    "fr": "Koutaba"
  },
  {
    "code": "CM008008006",
    "regionCode": "CM008",
    "subdivisionCode": "CM008008",
    "en": "Magba",
    "fr": "Magba"
  },
  {
    "code": "CM008008007",
    "regionCode": "CM008",
    "subdivisionCode": "CM008008",
    "en": "Malantouen",
    "fr": "Malantouen"
  },
  {
    "code": "CM008008008",
    "regionCode": "CM008",
    "subdivisionCode": "CM008008",
    "en": "Massangam",
    "fr": "Massangam"
  },
  {
    "code": "CM008008009",
    "regionCode": "CM008",
    "subdivisionCode": "CM008008",
    "en": "Njimom",
    "fr": "Njimom"
  },
  {
    "code": "CM009001001",
    "regionCode": "CM009",
    "subdivisionCode": "CM009001",
    "en": "Bengbis",
    "fr": "Bengbis"
  },
  {
    "code": "CM009001002",
    "regionCode": "CM009",
    "subdivisionCode": "CM009001",
    "en": "Djoum",
    "fr": "Djoum"
  },
  {
    "code": "CM009001003",
    "regionCode": "CM009",
    "subdivisionCode": "CM009001",
    "en": "Meyomessala",
    "fr": "Meyomessala"
  },
  {
    "code": "CM009001004",
    "regionCode": "CM009",
    "subdivisionCode": "CM009001",
    "en": "Meyomessi",
    "fr": "Meyomessi"
  },
  {
    "code": "CM009001005",
    "regionCode": "CM009",
    "subdivisionCode": "CM009001",
    "en": "Mintom",
    "fr": "Mintom"
  },
  {
    "code": "CM009001006",
    "regionCode": "CM009",
    "subdivisionCode": "CM009001",
    "en": "Oveng",
    "fr": "Oveng"
  },
  {
    "code": "CM009001007",
    "regionCode": "CM009",
    "subdivisionCode": "CM009001",
    "en": "Sangmelima",
    "fr": "Sangmelima"
  },
  {
    "code": "CM009001008",
    "regionCode": "CM009",
    "subdivisionCode": "CM009001",
    "en": "Zoetele",
    "fr": "Zoetele"
  },
  {
    "code": "CM009002001",
    "regionCode": "CM009",
    "subdivisionCode": "CM009002",
    "en": "Biwong-Bane",
    "fr": "Biwong-Bane"
  },
  {
    "code": "CM009002002",
    "regionCode": "CM009",
    "subdivisionCode": "CM009002",
    "en": "Biwong-Bulu",
    "fr": "Biwong-Bulu"
  },
  {
    "code": "CM009002003",
    "regionCode": "CM009",
    "subdivisionCode": "CM009002",
    "en": "Ebolowa 1er",
    "fr": "Ebolowa 1er"
  },
  {
    "code": "CM009002004",
    "regionCode": "CM009",
    "subdivisionCode": "CM009002",
    "en": "Ebolowa 2e",
    "fr": "Ebolowa 2e"
  },
  {
    "code": "CM009002005",
    "regionCode": "CM009",
    "subdivisionCode": "CM009002",
    "en": "Efoulan",
    "fr": "Efoulan"
  },
  {
    "code": "CM009002006",
    "regionCode": "CM009",
    "subdivisionCode": "CM009002",
    "en": "Mengong",
    "fr": "Mengong"
  },
  {
    "code": "CM009002007",
    "regionCode": "CM009",
    "subdivisionCode": "CM009002",
    "en": "Mvangane",
    "fr": "Mvangane"
  },
  {
    "code": "CM009002008",
    "regionCode": "CM009",
    "subdivisionCode": "CM009002",
    "en": "Ngoulemakong",
    "fr": "Ngoulemakong"
  },
  {
    "code": "CM009003001",
    "regionCode": "CM009",
    "subdivisionCode": "CM009003",
    "en": "Akom 2",
    "fr": "Akom 2"
  },
  {
    "code": "CM009003002",
    "regionCode": "CM009",
    "subdivisionCode": "CM009003",
    "en": "Bipindi",
    "fr": "Bipindi"
  },
  {
    "code": "CM009003003",
    "regionCode": "CM009",
    "subdivisionCode": "CM009003",
    "en": "Campo",
    "fr": "Campo"
  },
  {
    "code": "CM009003004",
    "regionCode": "CM009",
    "subdivisionCode": "CM009003",
    "en": "Kribi 1er",
    "fr": "Kribi 1er"
  },
  {
    "code": "CM009003005",
    "regionCode": "CM009",
    "subdivisionCode": "CM009003",
    "en": "Kribi 2e",
    "fr": "Kribi 2e"
  },
  {
    "code": "CM009003006",
    "regionCode": "CM009",
    "subdivisionCode": "CM009003",
    "en": "Lokoundje",
    "fr": "Lokoundje"
  },
  {
    "code": "CM009003007",
    "regionCode": "CM009",
    "subdivisionCode": "CM009003",
    "en": "Lolodorf",
    "fr": "Lolodorf"
  },
  {
    "code": "CM009003008",
    "regionCode": "CM009",
    "subdivisionCode": "CM009003",
    "en": "Mvengue",
    "fr": "Mvengue"
  },
  {
    "code": "CM009003009",
    "regionCode": "CM009",
    "subdivisionCode": "CM009003",
    "en": "Niete",
    "fr": "Niete"
  },
  {
    "code": "CM009004001",
    "regionCode": "CM009",
    "subdivisionCode": "CM009004",
    "en": "Ambam",
    "fr": "Ambam"
  },
  {
    "code": "CM009004002",
    "regionCode": "CM009",
    "subdivisionCode": "CM009004",
    "en": "Kye-Ossi",
    "fr": "Kye-Ossi"
  },
  {
    "code": "CM009004003",
    "regionCode": "CM009",
    "subdivisionCode": "CM009004",
    "en": "Maan",
    "fr": "Maan"
  },
  {
    "code": "CM009004004",
    "regionCode": "CM009",
    "subdivisionCode": "CM009004",
    "en": "Olamze",
    "fr": "Olamze"
  },
  {
    "code": "CM010001001",
    "regionCode": "CM010",
    "subdivisionCode": "CM010001",
    "en": "Buea",
    "fr": "Buea"
  },
  {
    "code": "CM010001002",
    "regionCode": "CM010",
    "subdivisionCode": "CM010001",
    "en": "Limbe 1st",
    "fr": "Limbe 1st"
  },
  {
    "code": "CM010001003",
    "regionCode": "CM010",
    "subdivisionCode": "CM010001",
    "en": "Limbe 2nd",
    "fr": "Limbe 2nd"
  },
  {
    "code": "CM010001004",
    "regionCode": "CM010",
    "subdivisionCode": "CM010001",
    "en": "Limbe 3rd",
    "fr": "Limbe 3rd"
  },
  {
    "code": "CM010001005",
    "regionCode": "CM010",
    "subdivisionCode": "CM010001",
    "en": "Muyuka",
    "fr": "Muyuka"
  },
  {
    "code": "CM010001006",
    "regionCode": "CM010",
    "subdivisionCode": "CM010001",
    "en": "Tiko",
    "fr": "Tiko"
  },
  {
    "code": "CM010001007",
    "regionCode": "CM010",
    "subdivisionCode": "CM010001",
    "en": "West-Coast",
    "fr": "West-Coast"
  },
  {
    "code": "CM010002001",
    "regionCode": "CM010",
    "subdivisionCode": "CM010002",
    "en": "Bangem",
    "fr": "Bangem"
  },
  {
    "code": "CM010002002",
    "regionCode": "CM010",
    "subdivisionCode": "CM010002",
    "en": "Nguti",
    "fr": "Nguti"
  },
  {
    "code": "CM010002003",
    "regionCode": "CM010",
    "subdivisionCode": "CM010002",
    "en": "Tombel",
    "fr": "Tombel"
  },
  {
    "code": "CM010003001",
    "regionCode": "CM010",
    "subdivisionCode": "CM010003",
    "en": "Alou",
    "fr": "Alou"
  },
  {
    "code": "CM010003002",
    "regionCode": "CM010",
    "subdivisionCode": "CM010003",
    "en": "Fontem",
    "fr": "Fontem"
  },
  {
    "code": "CM010003003",
    "regionCode": "CM010",
    "subdivisionCode": "CM010003",
    "en": "Wabane",
    "fr": "Wabane"
  },
  {
    "code": "CM010004001",
    "regionCode": "CM010",
    "subdivisionCode": "CM010004",
    "en": "Akwaya",
    "fr": "Akwaya"
  },
  {
    "code": "CM010004002",
    "regionCode": "CM010",
    "subdivisionCode": "CM010004",
    "en": "Eyumodjock",
    "fr": "Eyumodjock"
  },
  {
    "code": "CM010004003",
    "regionCode": "CM010",
    "subdivisionCode": "CM010004",
    "en": "Mamfe",
    "fr": "Mamfe"
  },
  {
    "code": "CM010004004",
    "regionCode": "CM010",
    "subdivisionCode": "CM010004",
    "en": "Upper Bayang",
    "fr": "Upper Bayang"
  },
  {
    "code": "CM010005001",
    "regionCode": "CM010",
    "subdivisionCode": "CM010005",
    "en": "Konye",
    "fr": "Konye"
  },
  {
    "code": "CM010005002",
    "regionCode": "CM010",
    "subdivisionCode": "CM010005",
    "en": "Kumba 1st",
    "fr": "Kumba 1st"
  },
  {
    "code": "CM010005003",
    "regionCode": "CM010",
    "subdivisionCode": "CM010005",
    "en": "Kumba 2nd",
    "fr": "Kumba 2nd"
  },
  {
    "code": "CM010005004",
    "regionCode": "CM010",
    "subdivisionCode": "CM010005",
    "en": "Kumba 3rd",
    "fr": "Kumba 3rd"
  },
  {
    "code": "CM010005005",
    "regionCode": "CM010",
    "subdivisionCode": "CM010005",
    "en": "Mbonge",
    "fr": "Mbonge"
  },
  {
    "code": "CM010006001",
    "regionCode": "CM010",
    "subdivisionCode": "CM010006",
    "en": "Bamusso",
    "fr": "Bamusso"
  },
  {
    "code": "CM010006002",
    "regionCode": "CM010",
    "subdivisionCode": "CM010006",
    "en": "Dikome Balue",
    "fr": "Dikome Balue"
  },
  {
    "code": "CM010006003",
    "regionCode": "CM010",
    "subdivisionCode": "CM010006",
    "en": "Ekondo Titi",
    "fr": "Ekondo Titi"
  },
  {
    "code": "CM010006004",
    "regionCode": "CM010",
    "subdivisionCode": "CM010006",
    "en": "Idabato",
    "fr": "Idabato"
  },
  {
    "code": "CM010006005",
    "regionCode": "CM010",
    "subdivisionCode": "CM010006",
    "en": "Isangele",
    "fr": "Isangele"
  },
  {
    "code": "CM010006006",
    "regionCode": "CM010",
    "subdivisionCode": "CM010006",
    "en": "Kombo Abedimo",
    "fr": "Kombo Abedimo"
  },
  {
    "code": "CM010006007",
    "regionCode": "CM010",
    "subdivisionCode": "CM010006",
    "en": "Kombo Itindi",
    "fr": "Kombo Itindi"
  },
  {
    "code": "CM010006008",
    "regionCode": "CM010",
    "subdivisionCode": "CM010006",
    "en": "Mundemba",
    "fr": "Mundemba"
  },
  {
    "code": "CM010006009",
    "regionCode": "CM010",
    "subdivisionCode": "CM010006",
    "en": "Toko",
    "fr": "Toko"
  }
];

export function getCameroonRegionName(code: string, locale: "en" | "fr"): string {
  return CAMEROON_REGIONS.find((item) => item.code === code)?.[locale] ?? "";
}

export function getCameroonSubdivisionName(code: string, locale: "en" | "fr"): string {
  return CAMEROON_SUBDIVISIONS.find((item) => item.code === code)?.[locale] ?? "";
}