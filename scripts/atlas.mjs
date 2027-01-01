// The real maps: which countries and regions make each territory and each zone.
//
// A territory is [English name, Italian name, ...where]. "ITA" is a whole country, "ITA:Sicily|Lazio"
// some of its regions (names as in Natural Earth), and "[west,south,east,north]" keeps only the part
// inside that box. Land goes to the first territory that claims it, so "the rest of a country" is simply
// that country listed later. `sea` are the sea routes. `at` is the centre of the projection.
//
// These maps are simplified for play: several countries are joined, split or enlarged, and nothing here
// is meant as a statement about borders.
export const ATLAS = {
  europe: {
    en: 'Europe', it: 'Europa', at: [16, 53], clip: [-25, 34, 62, 71.5],
    zones: [
      ['Nordic Countries', 'Paesi nordici', [
        ['Iceland', 'Islanda', 'ISL'], ['Norway', 'Norvegia', 'NOR[-10,50,14,66]'], ['Lapland', 'Lapponia', 'NOR', 'SWE:Norrbotten|Västerbotten', 'FIN[18,66,32,72]'],
        ['Sweden', 'Svezia', 'SWE'], ['Finland', 'Finlandia', 'FIN', 'ALD'], ['Denmark', 'Danimarca', 'DNK'],
      ]],
      ['British Isles', 'Isole britanniche', [
        ['Scotland', 'Scozia', 'GBR:Scotland'], ['Northern England', 'Inghilterra del Nord', 'GBR:England[-7,53,3,57]'], ['Southern England', 'Inghilterra del Sud', 'GBR:England'],
        ['Wales', 'Galles', 'GBR:Wales'], ['Northern Ireland', 'Irlanda del Nord', 'GBR:Northern Ireland'], ['Ireland', 'Irlanda', 'IRL'],
      ]],
      ['Western Europe', 'Europa occidentale', [
        ['Brittany and Normandy', 'Bretagna e Normandia', 'FRA:Bretagne|Normandie|Pays de la Loire'], ['Northern France', 'Francia del Nord', 'FRA:Hauts-de-France|Grand Est|Île-de-France|Centre-Val de Loire|Bourgogne-Franche-Comté'],
        ['Aquitaine', 'Aquitania', 'FRA:Nouvelle-Aquitaine|Occitanie'], ['Southern France', 'Francia del Sud', 'FRA:Auvergne-Rhône-Alpes|Provence-Alpes-Côte-d\'Azur', 'MCO'],
        ['Belgium and Luxembourg', 'Belgio e Lussemburgo', 'BEL', 'LUX'], ['Netherlands', 'Paesi Bassi', 'NLD'],
      ]],
      ['Iberia', 'Iberia', [
        ['Portugal', 'Portogallo', 'PRT'], ['Northern Spain', 'Spagna del Nord', 'ESP:Galicia|Asturias|Cantabria|Castilla y León|País Vasco|La Rioja|Foral de Navarra'],
        ['Andalusia', 'Andalusia', 'ESP:Andalucía'], ['Eastern Spain', 'Spagna orientale', 'ESP:Aragón|Cataluña|Valenciana|Murcia', 'AND'], ['Castile', 'Castiglia', 'ESP:Madrid|Castilla-La Mancha|Extremadura'],
      ]],
      ['Italy', 'Italia', [
        ['Northwest Italy', 'Italia nordoccidentale', "ITA:Valle d'Aosta|Piemonte|Lombardia|Liguria"], ['Northeast Italy', 'Italia nordorientale', 'ITA:Trentino-Alto Adige|Veneto|Friuli-Venezia Giulia|Emilia-Romagna'],
        ['Central Italy', 'Italia centrale', 'ITA:Toscana|Umbria|Marche|Lazio', 'SMR', 'VAT'], ['Southern Italy', 'Italia del Sud', 'ITA:Abruzzo|Molise|Campania|Apulia|Basilicata|Calabria'], ['Sicily', 'Sicilia', 'ITA:Sicily'], ['Sardinia', 'Sardegna', 'ITA:Sardegna'],
      ]],
      ['Central Europe', 'Europa centrale', [
        ['Northern Germany', 'Germania del Nord', 'DEU:Schleswig-Holstein|Niedersachsen|Bremen|Hamburg|Nordrhein-Westfalen'], ['Eastern Germany', 'Germania orientale', 'DEU:Brandenburg|Berlin|Mecklenburg-Vorpommern|Sachsen|Sachsen-Anhalt|Thüringen'],
        ['Southern Germany', 'Germania del Sud', 'DEU'], ['Switzerland', 'Svizzera', 'CHE', 'LIE'], ['Austria', 'Austria', 'AUT'], ['Czechia', 'Cechia', 'CZE'], ['Slovakia', 'Slovacchia', 'SVK'], ['Hungary', 'Ungheria', 'HUN'],
        ['Western Poland', 'Polonia occidentale', 'POL[13,48,19,56]'], ['Eastern Poland', 'Polonia orientale', 'POL'],
      ]],
      ['Balkans', 'Balcani', [
        ['Slovenia and Croatia', 'Slovenia e Croazia', 'SVN', 'HRV'], ['Bosnia and Montenegro', 'Bosnia e Montenegro', 'BIH', 'MNE'], ['Serbia and Kosovo', 'Serbia e Kosovo', 'SRB', 'KOS'],
        ['Albania and North Macedonia', 'Albania e Macedonia del Nord', 'ALB', 'MKD'], ['Greece', 'Grecia', 'GRC'], ['Bulgaria', 'Bulgaria', 'BGR'], ['Romania', 'Romania', 'ROU'],
      ]],
      ['Eastern Europe', 'Europa orientale', [
        ['Estonia', 'Estonia', 'EST'], ['Latvia', 'Lettonia', 'LVA'], ['Lithuania', 'Lituania', 'LTU'], ['Belarus', 'Bielorussia', 'BLR'],
        ['Western Ukraine', 'Ucraina occidentale', 'UKR[20,44,31,53]'], ['Eastern Ukraine', 'Ucraina orientale', 'UKR', 'RUS:Crimea|Sevastopol'], ['Moldova', 'Moldavia', 'MDA'],
      ]],
      ['Russia', 'Russia', [
        ['Karelia', 'Carelia', 'RUS:Murmansk|Karelia'], ['Northwest Russia', 'Russia nordoccidentale', 'RUS:Leningrad|City of St. Petersburg|Pskov|Novgorod|Vologda'],
        ['Arkhangelsk', 'Arcangelo', "RUS:Arkhangel'sk|Komi|Nenets"],
        ['Central Russia', 'Russia centrale', "RUS:Smolensk|Bryansk|Kursk|Belgorod|Voronezh|Lipetsk|Tambov|Orel|Kaluga|Tula|Ryazan'|Moskovskaya|Moskva|Tver'|Yaroslavl'|Vladimir|Ivanovo|Kostroma"],
        ['Volga', 'Volga', "RUS:Nizhegorod|Mordovia|Chuvash|Mariy-El|Tatarstan|Ul'yanovsk|Penza|Samara|Saratov|Kirov|Udmurt"], ['Urals', 'Urali', "RUS:Perm'|Bashkortostan|Orenburg"],
        ['Southern Russia', 'Russia del Sud', "RUS:Rostov|Volgograd|Astrakhan'|Kalmyk|Krasnodar|Adygey|Stavropol'|Karachay-Cherkess|Kabardin-Balkar|North Ossetia|Ingush|Chechnya|Dagestan"],
      ]],
    ],
    sea: ['Iceland>Scotland', 'Iceland>Norway', 'Scotland>Norway', 'Northern Ireland>Scotland', 'Ireland>Wales', 'Southern England>Brittany and Normandy', 'Southern England>Netherlands', 'Denmark>Sweden', 'Denmark>Norway', 'Finland>Estonia', 'Sweden>Latvia', 'Sardinia>Central Italy', 'Sardinia>Eastern Spain', 'Sicily>Southern Italy', 'Southern Italy>Albania and North Macedonia', 'Sicily>Sardinia'],
  },

  asia: {
    en: 'Asia', it: 'Asia', at: [86, 36], clip: [25, -11.5, 191, 78],
    zones: [
      ['Siberia', 'Siberia', [
        ['Ural Region', 'Regione degli Urali', "RUS:Sverdlovsk|Chelyabinsk|Kurgan|Tyumen'"], ['Yugra', 'Jugra', 'RUS:Khanty-Mansiy|Yamal-Nenets'], ['Western Siberia', 'Siberia occidentale', 'RUS:Omsk|Novosibirsk|Tomsk|Altay|Gorno-Altay|Kemerovo'],
        ['Krasnoyarsk', 'Krasnojarsk', 'RUS:Krasnoyarsk|Khakass|Tuva'], ['Baikal', 'Bajkal', 'RUS:Irkutsk|Buryat|Chita'], ['Yakutia', 'Jacuzia', 'RUS:Sakha (Yakutia)'],
        ['Amur', 'Amur', "RUS:Amur|Yevrey|Khabarovsk|Primor'ye|Sakhalin"], ['Kamchatka', 'Kamčatka', 'RUS:Kamchatka|Maga Buryatdan|Chukchi Autonomous Okrug'],
      ]],
      ['Middle East', 'Medio Oriente', [
        ['Turkey', 'Turchia', 'TUR[25,35,48,43]'], ['Caucasus', 'Caucaso', 'GEO', 'ARM', 'AZE'], ['Syria and Lebanon', 'Siria e Libano', 'SYR', 'LBN'], ['Israel, Palestine and Jordan', 'Israele, Palestina e Giordania', 'ISR', 'PSX', 'JOR'],
        ['Iraq', 'Iraq', 'IRQ', 'KWT'], ['Western Iran', 'Iran occidentale', 'IRN[44,24,54,40]'], ['Eastern Iran', 'Iran orientale', 'IRN'], ['Hejaz', 'Hegiaz', 'SAU[34,15,44,33]'], ['Eastern Arabia', 'Arabia orientale', 'SAU', 'QAT', 'BHR'], ['Yemen', 'Yemen', 'YEM'], ['Oman and the Emirates', 'Oman ed Emirati', 'OMN', 'ARE'],
      ]],
      ['Central Asia', 'Asia centrale', [
        ['Western Kazakhstan', 'Kazakistan occidentale', 'KAZ[46,40,66,56]'], ['Eastern Kazakhstan', 'Kazakistan orientale', 'KAZ', 'KAB'], ['Turkmenistan', 'Turkmenistan', 'TKM'], ['Uzbekistan', 'Uzbekistan', 'UZB'], ['Kyrgyzstan and Tajikistan', 'Kirghizistan e Tagikistan', 'KGZ', 'TJK'], ['Afghanistan', 'Afghanistan', 'AFG'],
      ]],
      ['Indian Subcontinent', 'Subcontinente indiano', [
        ['Pakistan', 'Pakistan', 'PAK'], ['Himalaya', 'Himalaya', 'IND:Ladakh|Jammu and Kashmir|Himachal Pradesh|Uttarakhand', 'KAS', 'NPL', 'BTN'], ['Ganges', 'Gange', 'IND:Uttar Pradesh|Bihar|Delhi|Haryana|Punjab|Chandigarh|Jharkhand'],
        ['Western India', 'India occidentale', 'IND:Rajasthan|Gujarat|Madhya Pradesh|Dadra and Nagar Haveli and Daman and Diu'], ['Deccan', 'Deccan', 'IND:Maharashtra|Goa|Telangana|Odisha|Chhattisgarh'], ['Southern India', 'India del Sud', 'IND:Karnataka|Kerala|Tamil Nadu|Andhra Pradesh|Puducherry'],
        ['Bengal and Assam', 'Bengala e Assam', 'BGD', 'IND:West Bengal|Assam|Meghalaya|Tripura|Mizoram|Manipur|Nagaland|Arunachal Pradesh|Sikkim'], ['Sri Lanka', 'Sri Lanka', 'LKA'],
      ]],
      ['China and Mongolia', 'Cina e Mongolia', [
        ['Mongolia', 'Mongolia', 'MNG'], ['Xinjiang', 'Xinjiang', 'CHN:Xinjiang'], ['Tibet', 'Tibet', 'CHN:Xizang'], ['Qinghai and Gansu', 'Qinghai e Gansu', 'CHN:Qinghai|Gansu|Ningxia'], ['Inner Mongolia', 'Mongolia interna', 'CHN:Inner Mongol'],
        ['Northeast China', 'Cina nordorientale', 'CHN:Heilongjiang|Jilin|Liaoning'], ['North China', 'Cina del Nord', 'CHN:Hebei|Beijing|Tianjin|Shanxi|Shandong|Shaanxi|Henan'], ['East China', 'Cina orientale', 'CHN:Jiangsu|Shanghai|Zhejiang|Anhui|Jiangxi|Fujian|Hubei'],
        ['Sichuan and Yunnan', 'Sichuan e Yunnan', 'CHN:Sichuan|Chongqing|Yunnan|Guizhou'], ['South China', 'Cina del Sud', 'CHN:Guangxi|Guangdong|Hunan|Hainan', 'HKG', 'MAC'],
      ]],
      ['Pacific Rim', 'Costa del Pacifico', [
        ['North Korea', 'Corea del Nord', 'PRK'], ['South Korea', 'Corea del Sud', 'KOR'], ['Hokkaido', 'Hokkaido', 'JPN:Hokkaidō'], ['Eastern Honshu', 'Honshu orientale', 'JPN[136.6,33,143,42]'], ['Western Japan', 'Giappone occidentale', 'JPN[129,30.5,137,38]'], ['Taiwan', 'Taiwan', 'TWN'],
      ]],
      ['Southeast Asia', 'Sud-est asiatico', [
        ['Myanmar', 'Myanmar', 'MMR'], ['Thailand', 'Thailandia', 'THA'], ['Laos', 'Laos', 'LAO'], ['Cambodia', 'Cambogia', 'KHM'], ['Vietnam', 'Vietnam', 'VNM'], ['Malay Peninsula', 'Penisola malese', 'MYS[99,0,105,8]', 'SGP'],
        ['Sumatra', 'Sumatra', 'IDN[94,-6.5,106.2,7]'], ['Java', 'Giava', 'IDN[104,-9.5,117,-5.5]'], ['Borneo', 'Borneo', 'IDN[107,-5,119.2,5]', 'MYS', 'BRN'], ['Sulawesi', 'Sulawesi', 'IDN[118.5,-6.5,126,3]'], ['Philippines', 'Filippine', 'PHL'],
      ]],
    ],
    sea: ['Sri Lanka>Southern India', 'Taiwan>East China', 'Taiwan>Philippines', 'Western Japan>South Korea', 'Hokkaido>Eastern Honshu', 'Hokkaido>Amur', 'Malay Peninsula>Sumatra', 'Sumatra>Java', 'Java>Borneo', 'Borneo>Sulawesi', 'Borneo>Philippines', 'Borneo>Vietnam', 'Sulawesi>Philippines', 'Oman and the Emirates>Eastern Iran', 'Western India>Oman and the Emirates'],
  },

  africa: {
    en: 'Africa', it: 'Africa', at: [18, 2], clip: [-19, -36, 52, 38],
    zones: [
      ['North Africa', 'Nordafrica', [
        ['Morocco', 'Marocco', 'MAR'], ['Western Sahara', 'Sahara Occidentale', 'SAH'], ['Northern Algeria', 'Algeria del Nord', 'DZA[-10,30,13,38]'], ['Algerian Sahara', 'Sahara algerino', 'DZA'], ['Tunisia', 'Tunisia', 'TUN'], ['Libya', 'Libia', 'LBY'], ['Egypt', 'Egitto', 'EGY'],
      ]],
      ['West Africa', 'Africa occidentale', [
        ['Mauritania', 'Mauritania', 'MRT'], ['Senegal and Gambia', 'Senegal e Gambia', 'SEN', 'GMB'], ['Guinea', 'Guinea', 'GIN', 'GNB'], ['Sierra Leone and Liberia', 'Sierra Leone e Liberia', 'SLE', 'LBR'], ['Ivory Coast', "Costa d'Avorio", 'CIV'],
        ['Ghana', 'Ghana', 'GHA'], ['Togo and Benin', 'Togo e Benin', 'TGO', 'BEN'], ['Burkina Faso', 'Burkina Faso', 'BFA'], ['Mali', 'Mali', 'MLI'], ['Niger', 'Niger', 'NER'], ['Nigeria', 'Nigeria', 'NGA'],
      ]],
      ['Central Africa', 'Africa centrale', [
        ['Chad', 'Ciad', 'TCD'], ['Cameroon', 'Camerun', 'CMR'], ['Central African Republic', 'Repubblica Centrafricana', 'CAF'], ['Gabon and Equatorial Guinea', 'Gabon e Guinea Equatoriale', 'GAB', 'GNQ[9,0,12,3]'], ['Congo', 'Congo', 'COG'],
        ['Upper Congo', 'Alto Congo', 'COD:Orientale|Nord-Kivu|Sud-Kivu|Maniema'], ['Kinshasa', 'Kinshasa', 'COD:Équateur|Bandundu|Kinshasa City|Bas-Congo'], ['Katanga', 'Katanga', 'COD'],
      ]],
      ['East Africa', 'Africa orientale', [
        ['Sudan', 'Sudan', 'SDN'], ['South Sudan', 'Sud Sudan', 'SDS'], ['Eritrea and Djibouti', 'Eritrea e Gibuti', 'ERI', 'DJI'], ['Ethiopia', 'Etiopia', 'ETH'], ['Somalia', 'Somalia', 'SOM', 'SOL'], ['Kenya', 'Kenya', 'KEN'], ['Uganda', 'Uganda', 'UGA'], ['Rwanda and Burundi', 'Ruanda e Burundi', 'RWA', 'BDI'], ['Tanzania', 'Tanzania', 'TZA'],
      ]],
      ['Southern Africa', 'Africa australe', [
        ['Angola', 'Angola', 'AGO'], ['Zambia', 'Zambia', 'ZMB'], ['Malawi', 'Malawi', 'MWI'], ['Mozambique', 'Mozambico', 'MOZ'], ['Zimbabwe', 'Zimbabwe', 'ZWE'], ['Botswana', 'Botswana', 'BWA'], ['Namibia', 'Namibia', 'NAM'],
        ['Cape', 'Capo', 'ZAF:Western Cape|Northern Cape|Eastern Cape'], ['Eastern South Africa, Lesotho and Eswatini', 'Sudafrica orientale, Lesotho ed Eswatini', 'ZAF', 'LSO', 'SWZ'], ['Madagascar', 'Madagascar', 'MDG'],
      ]],
    ],
    sea: ['Madagascar>Mozambique', 'Madagascar>Eastern South Africa, Lesotho and Eswatini'],
  },

  northam: {
    en: 'North America', it: 'Nord America', at: [-92, 45], clip: [-169, 6.5, -10, 84],
    zones: [
      ['Arctic', 'Artico', [
        ['Alaska', 'Alaska', 'USA:Alaska'], ['Yukon', 'Yukon', 'CAN:Yukon'], ['Northwest Territories', "Territori del Nord-Ovest", 'CAN:Northwest Territories'], ['Nunavut', 'Nunavut', 'CAN:Nunavut[-121,60,-60,72]'], ['Arctic Islands', 'Isole artiche', 'CAN:Nunavut'], ['Greenland', 'Groenlandia', 'GRL'],
      ]],
      ['Canada', 'Canada', [
        ['British Columbia', 'Columbia Britannica', 'CAN:British Columbia'], ['Alberta', 'Alberta', 'CAN:Alberta'], ['Saskatchewan', 'Saskatchewan', 'CAN:Saskatchewan'], ['Manitoba', 'Manitoba', 'CAN:Manitoba'], ['Ontario', 'Ontario', 'CAN:Ontario'], ['Quebec', 'Québec', 'CAN:Québec'],
        ['Newfoundland and Labrador', 'Terranova e Labrador', 'CAN:Newfoundland and Labrador'], ['Maritimes', 'Province marittime', 'CAN:New Brunswick|Nova Scotia|Prince Edward Island'],
      ]],
      ['American West', 'Ovest americano', [
        ['Pacific Northwest', 'Nord-Ovest pacifico', 'USA:Washington|Oregon'], ['California', 'California', 'USA:California'], ['Great Basin', 'Gran Bacino', 'USA:Nevada|Utah'], ['Southwest', 'Sud-Ovest', 'USA:Arizona|New Mexico'], ['Northern Rockies', 'Rocciose del Nord', 'USA:Montana|Idaho'], ['Wyoming and Colorado', 'Wyoming e Colorado', 'USA:Wyoming|Colorado'],
      ]],
      ['Great Plains and Lakes', 'Grandi Pianure e Laghi', [
        ['Dakotas', 'Dakota', 'USA:North Dakota|South Dakota'], ['Nebraska and Kansas', 'Nebraska e Kansas', 'USA:Nebraska|Kansas'], ['Upper Lakes', 'Alti Laghi', 'USA:Minnesota|Wisconsin|Michigan'], ['Iowa and Missouri', 'Iowa e Missouri', 'USA:Iowa|Missouri'], ['Ohio Valley', "Valle dell'Ohio", 'USA:Illinois|Indiana|Ohio'],
      ]],
      ['American South', 'Sud americano', [
        ['Texas', 'Texas', 'USA:Texas'], ['Oklahoma and Arkansas', 'Oklahoma e Arkansas', 'USA:Oklahoma|Arkansas'], ['Gulf Coast', 'Costa del Golfo', 'USA:Louisiana|Mississippi|Alabama'], ['Tennessee and Kentucky', 'Tennessee e Kentucky', 'USA:Tennessee|Kentucky'], ['Georgia and the Carolinas', 'Georgia e Caroline', 'USA:Georgia|South Carolina|North Carolina'], ['Florida', 'Florida', 'USA:Florida'],
      ]],
      ['Northeast', 'Nord-Est', [
        ['Virginia and Maryland', 'Virginia e Maryland', 'USA:Virginia|West Virginia|Maryland|District of Columbia|Delaware'], ['Pennsylvania and New Jersey', 'Pennsylvania e New Jersey', 'USA:Pennsylvania|New Jersey'], ['New York', 'New York', 'USA:New York'], ['New England', 'Nuova Inghilterra', 'USA:Maine|Vermont|New Hampshire|Massachusetts|Connecticut|Rhode Island'],
      ]],
      ['Mexico', 'Messico', [
        ['Baja California', 'Bassa California', 'MEX:Baja California|Baja California Sur'], ['Northwest Mexico', 'Messico nordoccidentale', 'MEX:Sonora|Chihuahua|Sinaloa|Durango'], ['Northeast Mexico', 'Messico nordorientale', 'MEX:Coahuila|Nuevo León|Tamaulipas|San Luis Potosí|Zacatecas'],
        ['Yucatán', 'Yucatán', 'MEX:Yucatán|Campeche|Quintana Roo|Tabasco'], ['Oaxaca and Chiapas', 'Oaxaca e Chiapas', 'MEX:Oaxaca|Chiapas|Guerrero'], ['Central Mexico', 'Messico centrale', 'MEX'],
      ]],
      ['Central America and Caribbean', 'America centrale e Caraibi', [
        ['Guatemala and Belize', 'Guatemala e Belize', 'GTM', 'BLZ'], ['Honduras and El Salvador', 'Honduras ed El Salvador', 'HND', 'SLV'], ['Nicaragua', 'Nicaragua', 'NIC'], ['Costa Rica and Panama', 'Costa Rica e Panama', 'CRI', 'PAN'],
        ['Cuba', 'Cuba', 'CUB'], ['Jamaica', 'Giamaica', 'JAM'], ['Hispaniola', 'Hispaniola', 'HTI', 'DOM'], ['Puerto Rico', 'Porto Rico', 'PRI'],
      ]],
    ],
    sea: ['Greenland>Arctic Islands', 'Nunavut>Arctic Islands', 'Arctic Islands>Northwest Territories', 'Greenland>Newfoundland and Labrador', 'Nunavut>Quebec', 'Cuba>Florida', 'Cuba>Yucatán', 'Cuba>Hispaniola', 'Cuba>Jamaica', 'Jamaica>Hispaniola', 'Hispaniola>Puerto Rico', 'Jamaica>Costa Rica and Panama', 'Newfoundland and Labrador>Maritimes', 'Baja California>Northwest Mexico'],
  },

  southam: {
    en: 'South America', it: 'Sud America', at: [-60, -18], clip: [-82, -56, -34, 13],
    zones: [
      ['Caribbean Coast', 'Costa caraibica', [
        ['Northern Colombia', 'Colombia del Nord', 'COL[-80,5,-71,13]'], ['Southern Colombia', 'Colombia del Sud', 'COL'], ['Western Venezuela', 'Venezuela occidentale', 'VEN[-74,0,-66,13]'], ['Eastern Venezuela', 'Venezuela orientale', 'VEN'], ['Guyana', 'Guyana', 'GUY'], ['Suriname', 'Suriname', 'SUR'], ['French Guiana', 'Guyana francese', 'FRA:Guyane française'],
      ]],
      ['Andes', 'Ande', [
        ['Ecuador', 'Ecuador', 'ECU'], ['Amazonian Peru', 'Perù amazzonico', 'PER:Loreto|Ucayali|Madre de Dios'], ['Northern Peru', 'Perù del Nord', 'PER[-82,-10.5,-74,0]'], ['Southern Peru', 'Perù del Sud', 'PER'], ['Bolivian Highlands', 'Altopiano boliviano', 'BOL:La Paz|Oruro|Potosí|Cochabamba|Chuquisaca|Tarija'], ['Bolivian Lowlands', 'Bassopiano boliviano', 'BOL'],
      ]],
      ['Amazonia', 'Amazzonia', [
        ['Roraima', 'Roraima', 'BRA:Roraima'], ['Western Amazonas', 'Amazonas occidentale', 'BRA:Amazonas[-75,-10,-64.5,3]'], ['Eastern Amazonas', 'Amazonas orientale', 'BRA:Amazonas'], ['Acre and Rondônia', 'Acre e Rondônia', 'BRA:Acre|Rondônia'], ['Pará', 'Pará', 'BRA:Pará'], ['Amapá', 'Amapá', 'BRA:Amapá'], ['Mato Grosso', 'Mato Grosso', 'BRA:Mato Grosso'],
      ]],
      ['Eastern Brazil', 'Brasile orientale', [
        ['Tocantins and Goiás', 'Tocantins e Goiás', 'BRA:Tocantins|Goiás|Distrito Federal'], ['Maranhão and Piauí', 'Maranhão e Piauí', 'BRA:Maranhão|Piauí'], ['Ceará and Pernambuco', 'Ceará e Pernambuco', 'BRA:Ceará|Rio Grande do Norte|Paraíba|Pernambuco|Alagoas|Sergipe'], ['Bahia', 'Bahia', 'BRA:Bahia'],
        ['Minas Gerais', 'Minas Gerais', 'BRA:Minas Gerais'], ['Rio and Espírito Santo', 'Rio ed Espírito Santo', 'BRA:Rio de Janeiro|Espírito Santo'],
      ]],
      ['Paraná Basin', 'Bacino del Paraná', [
        ['Mato Grosso do Sul', 'Mato Grosso do Sul', 'BRA:Mato Grosso do Sul'], ['São Paulo', 'San Paolo', 'BRA:São Paulo'], ['Paraná and Santa Catarina', 'Paraná e Santa Catarina', 'BRA:Paraná|Santa Catarina'], ['Rio Grande do Sul', 'Rio Grande do Sul', 'BRA:Rio Grande do Sul'], ['Uruguay', 'Uruguay', 'URY'], ['Paraguay', 'Paraguay', 'PRY'],
      ]],
      ['Southern Cone', 'Cono Sud', [
        ['Mesopotamia', 'Mesopotamia argentina', 'ARG:Entre Ríos|Corrientes|Misiones'], ['Gran Chaco', 'Gran Chaco', 'ARG:Formosa|Chaco|Santiago del Estero|Santa Fe'], ['Northwest Argentina', 'Argentina nordoccidentale', 'ARG:Salta|Jujuy|Tucumán|Catamarca|La Rioja'], ['Cuyo and Córdoba', 'Cuyo e Córdoba', 'ARG:San Juan|Mendoza|San Luis|Córdoba'],
        ['Pampas', 'Pampas', 'ARG:Buenos Aires|Ciudad de Buenos Aires|La Pampa'], ['Northern Patagonia', 'Patagonia del Nord', 'ARG:Neuquén|Río Negro|Chubut'], ['Southern Patagonia', 'Patagonia del Sud', 'ARG', 'CHL:Magallanes y Antártica Chilena'],
        ['Atacama', 'Atacama', 'CHL[-72,-29.5,-66,-17]'], ['Central Chile', 'Cile centrale', 'CHL[-76,-38.5,-69,-29]'], ['Southern Chile', 'Cile del Sud', 'CHL'],
      ]],
    ],
    sea: [],
  },

  oceania: {
    en: 'Oceania', it: 'Oceania', at: [153, -22], clip: [112, -48, 190, 1],
    zones: [
      ['Western Australia', 'Australia Occidentale', [
        ['Kimberley', 'Kimberley', 'AUS:Western Australia[112,-20,130,-12]'], ['Pilbara', 'Pilbara', 'AUS:Western Australia[112,-25.5,121.5,-18]'], ['Gibson Desert', 'Deserto di Gibson', 'AUS:Western Australia[121,-28,130,-18]'], ['Swan Coast', 'Costa dello Swan', 'AUS:Western Australia[112,-36,119.5,-25]'], ['Goldfields', 'Terre dell\'oro', 'AUS:Western Australia'],
      ]],
      ['Central Australia', 'Australia centrale', [
        ['Top End', 'Top End', 'AUS:Northern Territory[128,-18.5,139,-10]'], ['Red Centre', 'Centro Rosso', 'AUS:Northern Territory'], ['Outback', 'Outback', 'AUS:South Australia[128,-31,142,-25]'], ['South Australia Coast', 'Costa meridionale', 'AUS:South Australia'],
      ]],
      ['Eastern Australia', 'Australia orientale', [
        ['Cape York', 'Capo York', 'AUS:Queensland[137,-19,147,-9]'], ['Central Queensland', 'Queensland centrale', 'AUS:Queensland[137,-24,152,-18]'], ['Southern Queensland', 'Queensland del Sud', 'AUS:Queensland'], ['Western New South Wales', 'Nuovo Galles occidentale', 'AUS:New South Wales[140,-36,147.5,-28]'], ['Sydney Coast', 'Costa di Sydney', 'AUS:New South Wales|Australian Capital Territory|Jervis Bay Territory[140,-38,154,-28]'], ['Victoria', 'Victoria', 'AUS:Victoria'], ['Tasmania', 'Tasmania', 'AUS:Tasmania'],
      ]],
      ['New Guinea', 'Nuova Guinea', [
        ["Bird's Head", "Penisola di Doberai", 'IDN:Papua Barat'], ['Western New Guinea', 'Nuova Guinea occidentale', 'IDN:Papua'], ['Sepik', 'Sepik', 'PNG:Sandaun|East Sepik|Madang|Enga|Western Highlands|Chimbu|Eastern Highlands'], ['Papua', 'Papua', 'PNG:Western|Gulf|Southern Highlands'], ['Morobe and Milne Bay', 'Morobe e Baia Milne', 'PNG:Morobe|Northern|Milne Bay|Central|National Capital District'], ['New Britain', 'Nuova Britannia', 'PNG:West New Britain|East New Britain|New Ireland'],
      ]],
      ['Pacific Islands', 'Isole del Pacifico', [
        ['Solomon Islands', 'Isole Salomone', 'SLB', 'PNG:North Solomons'], ['Vanuatu', 'Vanuatu', 'VUT'], ['New Caledonia', 'Nuova Caledonia', 'NCL'], ['Fiji', 'Figi', 'FJI'], ['Tonga', 'Tonga', 'TON'], ['Samoa', 'Samoa', 'WSM'],
      ]],
      ['New Zealand', 'Nuova Zelanda', [
        ['Auckland', 'Auckland', 'NZL:Northland|Auckland'], ['Waikato', 'Waikato', "NZL:Waikato|Bay of Plenty|Gisborne District"], ['Wellington', 'Wellington', "NZL:Wellington|Manawatu-Wanganui|Taranaki|Hawke's Bay"], ['Canterbury', 'Canterbury', 'NZL:Canterbury|West Coast|Marlborough District|Nelson City|Tasman District'], ['Otago and Southland', 'Otago e Southland', 'NZL:Southland|Otago'],
      ]],
    ],
    sea: ['Tasmania>Victoria', 'Cape York>Papua', "Top End>Western New Guinea", 'Kimberley>Bird\'s Head', 'Morobe and Milne Bay>New Britain', 'New Britain>Solomon Islands', 'Solomon Islands>Vanuatu', 'Vanuatu>New Caledonia', 'Vanuatu>Fiji', 'Fiji>Tonga', 'Samoa>Tonga', 'New Caledonia>Southern Queensland', 'New Caledonia>Auckland', 'Tonga>Auckland', 'Wellington>Canterbury', 'Canterbury>Tasmania', 'Otago and Southland>Tasmania'],
  },
};
