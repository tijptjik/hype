-- Refs #195. Evidence and exclusions in scripts/eln/book-locales.md.
-- Exact source text anchors each pair. No imported profile, operator or local revision IDs.
CREATE TABLE _elnBooks(fid TEXT PRIMARY KEY,layer TEXT,book TEXT,isbn TEXT,source TEXT,descr TEXT,addr TEXT);
-- A null body reuses the full translated synopsis for a missing description.
CREATE TABLE _elnCopy(fid TEXT,lang TEXT,prior TEXT,syn TEXT,body TEXT,street TEXT,base TEXT,PRIMARY KEY(fid,lang));
CREATE TABLE _elnAdd(fid TEXT,pid TEXT,val TEXT,opt TEXT,PRIMARY KEY(fid,pid));
CREATE TABLE _elnList(fid TEXT,lang TEXT,prior TEXT,items TEXT,PRIMARY KEY(fid,lang));
INSERT INTO _elnBooks VALUES('eln2024Spot001','lvWu_dCwiVZt','Kairos','9780811238533','In late-1980s East Berlin, nineteen-year-old Katharina begins an affair with Hans, a married writer in his fifties. Their increasingly destructive relationship unfolds alongside the collapse of East Germany.','In late-1980s East Berlin, nineteen-year-old Katharina begins an affair with Hans, a married writer in his fifties. Their increasingly destructive relationship unfolds alongside the collapse of East Germany.','Taschen, Shop 01-G02, Tai Kwun, 10 Hollywood Rd, Central');
INSERT INTO _elnCopy VALUES('eln2024Spot001','zh-hant','1980年代末的東柏林，十九歲的卡塔琳娜愛上了五十多歲的已婚作家漢斯。兩人的關係漸漸走向自毀，東德也同時走向瓦解。',NULL,'1980年代末的東柏林，十九歲的卡塔琳娜愛上了五十多歲的已婚作家漢斯。兩人的關係漸漸走向自毀，東德也同時走向瓦解。','中環荷李活道10號大館01-G02號舖 Taschen','Kairos');
INSERT INTO _elnCopy VALUES('eln2024Spot001','zh-hans','1980年代末的东柏林，十九岁的卡塔琳娜爱上了五十多岁的已婚作家汉斯。两人的关系渐渐走向自毁，东德也同时走向瓦解。',NULL,'1980年代末的东柏林，十九岁的卡塔琳娜爱上了五十多岁的已婚作家汉斯。两人的关系渐渐走向自毁，东德也同时走向瓦解。','中环荷李活道10号大馆01-G02号铺 Taschen','Kairos');
INSERT INTO _elnBooks VALUES('eln2024Spot002','lvWu_dCwiVZt','The Lake','9781913640521','Nami grows up beside a polluted, shrinking lake. Leaving his fishing village to search for his missing mother, he encounters a damaged world where survival demands courage and persistence.','Nami grows up beside a polluted, shrinking lake. Leaving his fishing village to search for his missing mother, he encounters a damaged world where survival demands courage and persistence.','Novalis Art Design, 197 Hollywood Road, Hong Kong');
INSERT INTO _elnCopy VALUES('eln2024Spot002','zh-hant','納米在受污染、日漸萎縮的湖邊長大。他離開漁村尋找失蹤的母親，在滿目瘡痍的世界裏，唯有勇氣和毅力才能讓他活下去。',NULL,'納米在受污染、日漸萎縮的湖邊長大。他離開漁村尋找失蹤的母親，在滿目瘡痍的世界裏，唯有勇氣和毅力才能讓他活下去。','荷李活道197號 Novalis Art Design','The Lake');
INSERT INTO _elnCopy VALUES('eln2024Spot002','zh-hans','纳米在受污染、日渐萎缩的湖边长大。他离开渔村寻找失踪的母亲，在满目疮痍的世界里，唯有勇气和毅力才能让他活下去。',NULL,'纳米在受污染、日渐萎缩的湖边长大。他离开渔村寻找失踪的母亲，在满目疮痍的世界里，唯有勇气和毅力才能让他活下去。','荷李活道197号 Novalis Art Design','The Lake');
INSERT INTO _elnBooks VALUES('eln2024Spot003','lvWu_dCwiVZt','My Stupid Intentions','9781681377285','Archy, a young stone marten, struggles to survive in a world of talking animals. Learning to read and write opens up questions about God, death and what it means to live with human awareness.','Archy, a young stone marten, struggles to survive in a world of talking animals. Learning to read and write opens up questions about God, death and what it means to live with human awareness.','La Biblioteca Italian Library, R H210, Block B, PMQ, 35 Aberdeen Street, Central');
INSERT INTO _elnCopy VALUES('eln2024Spot003','zh-hant','年輕的石貂阿奇在一個動物會說話的世界裏掙扎求存。學會讀寫後，他開始思索上帝、死亡，以及擁有人類意識意味着甚麼。',NULL,'年輕的石貂阿奇在一個動物會說話的世界裏掙扎求存。學會讀寫後，他開始思索上帝、死亡，以及擁有人類意識意味着甚麼。','中環鴨巴甸街35號元創方B座H210室 La Biblioteca 意大利圖書館','My Stupid Intentions');
INSERT INTO _elnCopy VALUES('eln2024Spot003','zh-hans','年轻的石貂阿奇在一个动物会说话的世界里挣扎求存。学会读写后，他开始思索上帝、死亡，以及拥有人类意识意味着甚么。',NULL,'年轻的石貂阿奇在一个动物会说话的世界里挣扎求存。学会读写后，他开始思索上帝、死亡，以及拥有人类意识意味着甚么。','中环鸭巴甸街35号元创方B座H210室 La Biblioteca 意大利图书馆','My Stupid Intentions');
INSERT INTO _elnBooks VALUES('eln2024Spot004','lvWu_dCwiVZt','Dear Dickhead','9781529430820','An insulting social-media post starts an unlikely correspondence between novelist Oscar and actress Rebecca. Their exchanges confront addiction, ageing, celebrity and sexual misconduct while gradually making room for friendship.','An insulting social-media post starts an unlikely correspondence between novelist Oscar and actress Rebecca. Their exchanges confront addiction, ageing, celebrity and sexual misconduct while gradually making room for friendship.','La Galerie, G/F, 74 Hollywood Road, Central');
INSERT INTO _elnCopy VALUES('eln2024Spot004','zh-hant','一則冒犯人的社交媒體帖文，意外促成小說家奧斯卡與女演員麗貝卡的通信。兩人談及成癮、衰老、名氣及性失當，漸漸建立友誼。',NULL,'一則冒犯人的社交媒體帖文，意外促成小說家奧斯卡與女演員麗貝卡的通信。兩人談及成癮、衰老、名氣及性失當，漸漸建立友誼。','中環荷李活道74號地下 La Galerie','Dear Dickhead');
INSERT INTO _elnCopy VALUES('eln2024Spot004','zh-hans','一则冒犯人的社交媒体帖文，意外促成小说家奥斯卡与女演员丽贝卡的通信。两人谈及成瘾、衰老、名气及性失当，渐渐建立友谊。',NULL,'一则冒犯人的社交媒体帖文，意外促成小说家奥斯卡与女演员丽贝卡的通信。两人谈及成瘾、衰老、名气及性失当，渐渐建立友谊。','中环荷李活道74号地下 La Galerie','Dear Dickhead');
INSERT INTO _elnBooks VALUES('eln2025Book001','0bf1RYWdpaAt','Glorious People','9781782279488','Lena and Tatjana navigate the upheaval following the Soviet Union’s collapse. Their choices about migration, love and survival shape their daughters’ lives, linking the experiences of mothers and children across Ukraine and Germany.','Lena and Tatjana navigate the upheaval following the Soviet Union’s collapse. Their choices about migration, love and survival shape their daughters’ lives, linking the experiences of mothers and children across Ukraine and Germany.','Project House 1 Queen''s Rd W, Sheung Wan, Hong Kong');
INSERT INTO _elnCopy VALUES('eln2025Book001','zh-hant','蘇聯解體後，莉娜和塔季揚娜在動盪中生活。她們在移民、愛情及生存上的抉擇影響女兒的一生，將兩代人的經歷連在一起。',NULL,'蘇聯解體後，莉娜和塔季揚娜在動盪中生活。她們在移民、愛情及生存上的抉擇影響女兒的一生，將兩代人的經歷連在一起。','上環皇后大道西1號 Project House','Glorious People');
INSERT INTO _elnCopy VALUES('eln2025Book001','zh-hans','苏联解体后，莉娜和塔季扬娜在动荡中生活。她们在移民、爱情及生存上的抉择影响女儿的一生，将两代人的经历连在一起。',NULL,'苏联解体后，莉娜和塔季扬娜在动荡中生活。她们在移民、爱情及生存上的抉择影响女儿的一生，将两代人的经历连在一起。','上环皇后大道西1号 Project House','Glorious People');
INSERT INTO _elnBooks VALUES('eln2025Book002','0bf1RYWdpaAt','Gerta','9781542043144','After the liberation of Brno in 1945, Gerta Schnirch is expelled with other ethnic Germans despite having a Czech mother. Carrying her infant daughter, she begins a decades-long struggle with displacement, injustice and the possibility of forgiveness.','After the liberation of Brno in 1945, Gerta Schnirch is expelled with other ethnic Germans despite having a Czech mother. Carrying her infant daughter, she begins a decades-long struggle with displacement, injustice and the possibility of forgiveness.','COMMAA, Shop 2, G/F, 11 Po Yan St, Sheung Wan, Hong Kong');
INSERT INTO _elnCopy VALUES('eln2025Book002','zh-hant','1945年布爾諾解放後，儘管母親是捷克人，格爾塔仍與其他德裔居民一同被驅逐。她抱着襁褓中的女兒，開始了長達數十年的流離生活。',NULL,'1945年布爾諾解放後，儘管母親是捷克人，格爾塔仍與其他德裔居民一同被驅逐。她抱着襁褓中的女兒，開始了長達數十年的流離生活。','上環普仁街11號地下2號舖 COMMAA','Gerta');
INSERT INTO _elnCopy VALUES('eln2025Book002','zh-hans','1945年布尔诺解放后，尽管母亲是捷克人，格尔塔仍与其他德裔居民一同被驱逐。她抱着襁褓中的女儿，开始了长达数十年的流离生活。',NULL,'1945年布尔诺解放后，尽管母亲是捷克人，格尔塔仍与其他德裔居民一同被驱逐。她抱着襁褓中的女儿，开始了长达数十年的流离生活。','上环普仁街11号地下2号铺 COMMAA','Gerta');
INSERT INTO _elnBooks VALUES('eln2025Book003','0bf1RYWdpaAt','Sad Tiger','9781644214671','Drawing on her experience of childhood sexual abuse, Sinno combines personal testimony with literary reflection. The book examines violence, memory and the limits of storytelling, asking how writing might help protect others.','Drawing on her experience of childhood sexual abuse, Sinno combines personal testimony with literary reflection. The book examines violence, memory and the limits of storytelling, asking how writing might help protect others.','La Galerie Paris 1839, G/F, 74 Hollywood Rd, Central, Hong Kong');
INSERT INTO _elnCopy VALUES('eln2025Book003','zh-hant','西諾以童年遭受性侵的經歷為起點，結合親身見證與文學反思，探討暴力、記憶和敘事的界限，以及書寫如何面對創傷。',NULL,'西諾以童年遭受性侵的經歷為起點，結合親身見證與文學反思，探討暴力、記憶和敘事的界限，以及書寫如何面對創傷。','中環荷李活道74號地下 La Galerie Paris 1839','Sad Tiger');
INSERT INTO _elnCopy VALUES('eln2025Book003','zh-hans','西诺以童年遭受性侵的经历为起点，结合亲身见证与文学反思，探讨暴力、记忆和叙事的界限，以及书写如何面对创伤。',NULL,'西诺以童年遭受性侵的经历为起点，结合亲身见证与文学反思，探讨暴力、记忆和叙事的界限，以及书写如何面对创伤。','中环荷李活道74号地下 La Galerie Paris 1839','Sad Tiger');
INSERT INTO _elnBooks VALUES('eln2025Book004','0bf1RYWdpaAt','Perfection','9781804271049','Anna and Tom build an enviable life as creative professionals in Berlin. Behind the apartment, photographs and carefully managed appearances, their dissatisfaction exposes the gap between an ideal online image and everyday experience.','Anna and Tom build an enviable life as creative professionals in Berlin. Behind the apartment, photographs and carefully managed appearances, their dissatisfaction exposes the gap between an ideal online image and everyday experience.','La Biblioteca Italian Library Hong Kong, PMQ - Hollywood, Central, Hong Kong');
INSERT INTO _elnCopy VALUES('eln2025Book004','zh-hant','安娜和湯姆在柏林從事創意工作，生活令人稱羨。然而，在公寓、照片和悉心經營的形象背後，兩人的不滿揭露了網上理想生活與現實的距離。',NULL,'安娜和湯姆在柏林從事創意工作，生活令人稱羨。然而，在公寓、照片和悉心經營的形象背後，兩人的不滿揭露了網上理想生活與現實的距離。','中環荷李活道元創方 La Biblioteca 香港意大利圖書館','Perfection');
INSERT INTO _elnCopy VALUES('eln2025Book004','zh-hans','安娜和汤姆在柏林从事创意工作，生活令人称羡。然而，在公寓、照片和悉心经营的形象背后，两人的不满揭露了网上理想生活与现实的距离。',NULL,'安娜和汤姆在柏林从事创意工作，生活令人称羡。然而，在公寓、照片和悉心经营的形象背后，两人的不满揭露了网上理想生活与现实的距离。','中环荷李活道元创方 La Biblioteca 香港意大利图书馆','Perfection');
INSERT INTO _elnBooks VALUES('eln2025Book005','0bf1RYWdpaAt','The End','9781953861429','After his mother’s death and his father’s release from prison, András Szabad moves to Budapest and discovers photography. His memories of family, artistic ambition and a consuming relationship form a portrait of life under authoritarianism.','After his mother’s death and his father’s release from prison, András Szabad moves to Budapest and discovers photography. His memories of family, artistic ambition and a consuming relationship form a portrait of life under authoritarianism.','Taste Library, H501, PMQ, 35 Aberdeen Street, Central');
INSERT INTO _elnCopy VALUES('eln2025Book005','zh-hant','母親去世、父親出獄後，安德拉什搬到布達佩斯，開始接觸攝影。他回憶家庭、藝術抱負和一段令人無法自拔的戀情。',NULL,'母親去世、父親出獄後，安德拉什搬到布達佩斯，開始接觸攝影。他回憶家庭、藝術抱負和一段令人無法自拔的戀情。','中環鴨巴甸街35號元創方H501室味道圖書館','The End');
INSERT INTO _elnCopy VALUES('eln2025Book005','zh-hans','母亲去世、父亲出狱后，安德拉什搬到布达佩斯，开始接触摄影。他回忆家庭、艺术抱负和一段令人无法自拔的恋情。',NULL,'母亲去世、父亲出狱后，安德拉什搬到布达佩斯，开始接触摄影。他回忆家庭、艺术抱负和一段令人无法自拔的恋情。','中环鸭巴甸街35号元创方H501室味道图书馆','The End');
INSERT INTO _elnBooks VALUES('eln2025Book006','0bf1RYWdpaAt','Fishing for the Little Pike','9781632063434','Each summer Elina returns to Lapland with three days to catch a particular pike or face a fatal curse. This year supernatural creatures and a detective investigating a murder complicate her task.','Each summer Elina returns to Lapland with three days to catch a particular pike or face a fatal curse. This year supernatural creatures and a detective investigating a murder complicate her task.','Habyt, 8 Wa In Fong West, Central');
INSERT INTO _elnCopy VALUES('eln2025Book006','zh-hant','每年夏天，埃莉娜都要回到拉普蘭，在三天內釣到一條指定的狗魚，否則便會遭受致命詛咒。今年，超自然生物與一名調查命案的警探讓任務變得更複雜。',NULL,'每年夏天，埃莉娜都要回到拉普蘭，在三天內釣到一條指定的狗魚，否則便會遭受致命詛咒。今年，超自然生物與一名調查命案的警探讓任務變得更複雜。','中環華賢坊西8號 Habyt','Fishing for the Little Pike');
INSERT INTO _elnCopy VALUES('eln2025Book006','zh-hans','每年夏天，埃莉娜都要回到拉普兰，在三天内钓到一条指定的狗鱼，否则便会遭受致命诅咒。今年，超自然生物与一名调查命案的警探让任务变得更复杂。',NULL,'每年夏天，埃莉娜都要回到拉普兰，在三天内钓到一条指定的狗鱼，否则便会遭受致命诅咒。今年，超自然生物与一名调查命案的警探让任务变得更复杂。','中环华贤坊西8号 Habyt','Fishing for the Little Pike');
INSERT INTO _elnBooks VALUES('eln2025Book007','0bf1RYWdpaAt','Dubliners','9780141199627','Fifteen stories follow ordinary Dublin lives through childhood, adolescence and adulthood. Moments of disappointment and revelation expose the distance between what people hope for and the lives they lead.','Fifteen stories follow ordinary Dublin lives through childhood, adolescence and adulthood. Moments of disappointment and revelation expose the distance between what people hope for and the lives they lead.','Bookazine Social, Tai Kwun, Central');
INSERT INTO _elnCopy VALUES('eln2025Book007','zh-hant','十五篇故事描繪都柏林普通人從童年、青春期到成年的生活。失望與頓悟的瞬間，揭示了理想與日常生活的距離。',NULL,'十五篇故事描繪都柏林普通人從童年、青春期到成年的生活。失望與頓悟的瞬間，揭示了理想與日常生活的距離。','中環大館 Bookazine Social','Dubliners');
INSERT INTO _elnCopy VALUES('eln2025Book007','zh-hans','十五篇故事描绘都柏林普通人从童年、青春期到成年的生活。失望与顿悟的瞬间，揭示了理想与日常生活的距离。',NULL,'十五篇故事描绘都柏林普通人从童年、青春期到成年的生活。失望与顿悟的瞬间，揭示了理想与日常生活的距离。','中环大馆 Bookazine Social','Dubliners');
INSERT INTO _elnBooks VALUES('eln2025Book008','0bf1RYWdpaAt','The City of Mist','9781474623131','This collection returns to the mysterious atmosphere of the Cemetery of Forgotten Books novels. Its stories bring together unusual characters, hidden histories and the gothic imagination associated with Zafón’s Barcelona.','This collection returns to the mysterious atmosphere of the Cemetery of Forgotten Books novels. Its stories bring together unusual characters, hidden histories and the gothic imagination associated with Zafón’s Barcelona.','Taste Library, H503, PMQ, 35 Aberdeen Street, Central');
INSERT INTO _elnCopy VALUES('eln2025Book008','zh-hant','這本故事集重現「遺忘書之墓」系列小說的神秘氛圍，將奇人、隱秘往事與哥德式想像交織在一起。',NULL,'這本故事集重現「遺忘書之墓」系列小說的神秘氛圍，將奇人、隱秘往事與哥德式想像交織在一起。','中環鴨巴甸街35號元創方H503室味道圖書館','The City of Mist');
INSERT INTO _elnCopy VALUES('eln2025Book008','zh-hans','这本故事集重现「遗忘书之墓」系列小说的神秘氛围，将奇人、隐秘往事与哥德式想像交织在一起。',NULL,'这本故事集重现「遗忘书之墓」系列小说的神秘氛围，将奇人、隐秘往事与哥德式想像交织在一起。','中环鸭巴甸街35号元创方H503室味道图书馆','The City of Mist');
INSERT INTO _elnBooks VALUES('eln2025Book009','0bf1RYWdpaAt','First Blood','9781609458447','Nothomb imagines her father’s life in his own voice, tracing the experiences and choices that formed him. The novel explores family, reconciliation and the personal history behind a life-threatening diplomatic crisis.','Nothomb imagines her father’s life in his own voice, tracing the experiences and choices that formed him. The novel explores family, reconciliation and the personal history behind a life-threatening diplomatic crisis.','Parenthèses, 2/F, Duke of Wellington House, 14-24 Wellington Street, Central');
INSERT INTO _elnCopy VALUES('eln2025Book009','zh-hant','諾彤以父親的口吻想像他的一生，追溯塑造他的經歷與選擇。小說探討家庭、和解，以及一場致命危機背後的個人歷史。',NULL,'諾彤以父親的口吻想像他的一生，追溯塑造他的經歷與選擇。小說探討家庭、和解，以及一場致命危機背後的個人歷史。','中環威靈頓街14至24號威靈頓公爵大廈2樓 Parenthèses','First Blood');
INSERT INTO _elnCopy VALUES('eln2025Book009','zh-hans','诺彤以父亲的口吻想像他的一生，追溯塑造他的经历与选择。小说探讨家庭、和解，以及一场致命危机背后的个人历史。',NULL,'诺彤以父亲的口吻想像他的一生，追溯塑造他的经历与选择。小说探讨家庭、和解，以及一场致命危机背后的个人历史。','中环威灵顿街14至24号威灵顿公爵大厦2楼 Parenthèses','First Blood');
INSERT INTO _elnBooks VALUES('eln2025Book010','0bf1RYWdpaAt','Death at Intervals','9781784871789','When people in an unnamed country stop dying, celebration gives way to practical and moral chaos. Death eventually resumes her work with advance warning letters, until one letter unexpectedly comes back.','When people in an unnamed country stop dying, celebration gives way to practical and moral chaos. Death eventually resumes her work with advance warning letters, until one letter unexpectedly comes back.','The Flying Club, 1802, 18/F, Wellington Place, 2-8 Wellington Street, Central');
INSERT INTO _elnCopy VALUES('eln2025Book010','zh-hant','某個無名國度的人突然不再死亡。歡慶隨即讓位給現實和道德上的混亂。死神終於復工，改為預先寄信通知，直到一封信意外退回。',NULL,'某個無名國度的人突然不再死亡。歡慶隨即讓位給現實和道德上的混亂。死神終於復工，改為預先寄信通知，直到一封信意外退回。','中環威靈頓街2至8號威靈頓廣場18樓1802室 The Flying Club','Death at Intervals');
INSERT INTO _elnCopy VALUES('eln2025Book010','zh-hans','某个无名国度的人突然不再死亡。欢庆随即让位给现实和道德上的混乱。死神终于复工，改为预先寄信通知，直到一封信意外退回。',NULL,'某个无名国度的人突然不再死亡。欢庆随即让位给现实和道德上的混乱。死神终于复工，改为预先寄信通知，直到一封信意外退回。','中环威灵顿街2至8号威灵顿广场18楼1802室 The Flying Club','Death at Intervals');
INSERT INTO _elnBooks VALUES('eln2025Book011','0bf1RYWdpaAt','The Alaska Sanders Affair','9781529433838','Eleven years after Alaska Sanders’s murder was apparently solved, writer Marcus Goldman and Sergeant Perry Gahalowood return to the case. New evidence unsettles the original verdict and reopens a complicated investigation.','Eleven years after Alaska Sanders’s murder was apparently solved, writer Marcus Goldman and Sergeant Perry Gahalowood return to the case. New evidence unsettles the original verdict and reopens a complicated investigation.','Wyndham Social, G/F, 33 Wyndham St, Central');
INSERT INTO _elnCopy VALUES('eln2025Book011','zh-hant','阿拉斯加·桑德斯遇害案看似告破十一年後，作家馬庫斯與警長佩里重新調查。新證據動搖了原來的判決，再次揭開錯綜複雜的案情。',NULL,'阿拉斯加·桑德斯遇害案看似告破十一年後，作家馬庫斯與警長佩里重新調查。新證據動搖了原來的判決，再次揭開錯綜複雜的案情。','中環雲咸街33號地下 Wyndham Social','The Alaska Sanders Affair');
INSERT INTO _elnCopy VALUES('eln2025Book011','zh-hans','阿拉斯加·桑德斯遇害案看似告破十一年后，作家马库斯与警长佩里重新调查。新证据动摇了原来的判决，再次揭开错综复杂的案情。',NULL,'阿拉斯加·桑德斯遇害案看似告破十一年后，作家马库斯与警长佩里重新调查。新证据动摇了原来的判决，再次揭开错综复杂的案情。','中环云咸街33号地下 Wyndham Social','The Alaska Sanders Affair');
INSERT INTO _elnBooks VALUES('eln2025Book012','0bf1RYWdpaAt','The Factory','9781961654242','A group of men restores an abandoned factory near a forgotten village to manufacture machines promising happiness. Their enterprise becomes a satirical, reflective exploration of community, everyday pleasure and the need to protect life.','A group of men restores an abandoned factory near a forgotten village to manufacture machines promising happiness. Their enterprise becomes a satirical, reflective exploration of community, everyday pleasure and the need to protect life.','Wyndham Social, G/F, 33 Wyndham St, Central');
INSERT INTO _elnCopy VALUES('eln2025Book012','zh-hant','一群男子修復偏僻村落附近的廢棄工廠，製造聲稱能帶來幸福的機器。這場實驗以諷刺筆觸反思社群與日常生活。',NULL,'一群男子修復偏僻村落附近的廢棄工廠，製造聲稱能帶來幸福的機器。這場實驗以諷刺筆觸反思社群與日常生活。','中環雲咸街33號地下 Wyndham Social','The Factory');
INSERT INTO _elnCopy VALUES('eln2025Book012','zh-hans','一群男子修复偏僻村落附近的废弃工厂，制造声称能带来幸福的机器。这场实验以讽刺笔触反思社群与日常生活。',NULL,'一群男子修复偏僻村落附近的废弃工厂，制造声称能带来幸福的机器。这场实验以讽刺笔触反思社群与日常生活。','中环云咸街33号地下 Wyndham Social','The Factory');
INSERT INTO _elnBooks VALUES('eln2025Book013','0bf1RYWdpaAt','Poems New and Collected','9780156011464','Poems spanning 1957–1997 explore ordinary life, history and human existence with wit, precision and philosophical curiosity.','Poems spanning 1957–1997 explore ordinary life, history and human existence with wit, precision and philosophical curiosity.','Ztoryhome, G/F, 118 Queen’s Road West, Sheung Wan');
INSERT INTO _elnCopy VALUES('eln2025Book013','zh-hant','這些寫於1957至1997年的詩作，以機智、精準和哲思探索日常生活、歷史與人的存在。',NULL,'這些寫於1957至1997年的詩作，以機智、精準和哲思探索日常生活、歷史與人的存在。','上環皇后大道西118號地下 Ztoryhome','Poems New and Collected');
INSERT INTO _elnCopy VALUES('eln2025Book013','zh-hans','这些写于1957至1997年的诗作，以机智、精准和哲思探索日常生活、历史与人的存在。',NULL,'这些写于1957至1997年的诗作，以机智、精准和哲思探索日常生活、历史与人的存在。','上环皇后大道西118号地下 Ztoryhome','Poems New and Collected');
INSERT INTO _elnBooks VALUES('eln2027BookCZ','zJJawV9ay56p','Ceilings','9788088628057','Awarded the Magnesia Litera Prose Book of the Year in 2013, Ceilings is a polyphonic novel kin to the work of Leonora Carrington and Unica Zürn. Taking place in a mental hospital in Prague where the “narrator” is undergoing detox treatment for substance abuse, the borders blur between inner experience and the outer world, between reality and dream. As the walls and ceilings hemming in the desire for freedom fantastically break open as if into the unknown and gender fluidly shifts between brother and sister, who are one and the same, Brabcová’s flights of imagination portray how difficult it is to “come out of oneself” and to engage with the other in a multifarious world that demands it of us, no matter how ambivalently.','Awarded the Magnesia Litera Prose Book of the Year in 2013, CEILINGS is a polyphonic novel kin to the work of Leonora Carrington and Unica Zürn. Taking place in a mental hospital in Prague where the “narrator” is undergoing detox treatment for substance abuse, the borders blur between inner experience and the outer world, between reality and dream. As the walls and ceilings hemming in the desire for freedom fantastically break open as if into the unknown and gender fluidly shifts between brother and sister, who are one and the same, Brabcová’s flights of imagination portray how difficult it is to “come out of oneself” and to engage with the other in a multifarious world that demands it of us, no matter how ambivalently. Ceilings by Zuzana Brabcová is translated from the Czech by Tereza Veverka Novická and published by Twisted Spoon Press in 2025.',NULL);
INSERT INTO _elnCopy VALUES('eln2027BookCZ','zh-hant','2013年獲 Magnesia Litera 年度散文作品獎的《Ceilings》是一部多聲部小說。敘事者在布拉格一所精神病院接受戒癮治療，內心與外界、現實與夢境的界線逐漸模糊。牆壁與天花板破開，兄妹的性別與身分流轉交疊。作者藉此描繪走出自我、與他人相遇的艱難。','2013年獲Magnesia Litera 年度散文作品獎的《Ceilings》，是一部多聲部小說，令人想起利奧諾拉·卡林頓和烏妮卡·楚恩的作品。「敘事者」在布拉格一家精神病院接受戒癮治療，內心與外界、現實與夢境的界線漸漸模糊。困住自由渴望的牆壁和天花板竟豁然裂開，彷彿通往未知之境。哥哥和妹妹本是同一個人，性別在兩者之間流轉。布拉布佐娃天馬行空的想像，道出了「走出自我」、與他人相交有多難。這個紛繁的世界偏偏要求我們這樣做，哪怕自身也充滿矛盾。','2013年獲Magnesia Litera 年度散文作品獎的《Ceilings》，是一部多聲部小說，令人想起利奧諾拉·卡林頓和烏妮卡·楚恩的作品。「敘事者」在布拉格一家精神病院接受戒癮治療，內心與外界、現實與夢境的界線漸漸模糊。困住自由渴望的牆壁和天花板竟豁然裂開，彷彿通往未知之境。哥哥和妹妹本是同一個人，性別在兩者之間流轉。布拉布佐娃天馬行空的想像，道出了「走出自我」、與他人相交有多難。這個紛繁的世界偏偏要求我們這樣做，哪怕自身也充滿矛盾。《Ceilings》由特蕾扎・韋韋爾卡・諾維茨卡從捷克文譯出，Twisted Spoon Press 於2025年出版。',NULL,'Ceilings');
INSERT INTO _elnCopy VALUES('eln2027BookCZ','zh-hans','2013年获 Magnesia Litera 年度散文作品奖的《Ceilings》是一部多声部小说。叙事者在布拉格一所精神病院接受戒瘾治疗，内心与外界、现实与梦境的界线逐渐模糊。墙壁与天花板破开，兄妹的性别与身分流转交叠。作者借此描绘走出自我、与他人相遇的艰难。','2013年获Magnesia Litera 年度散文作品奖的《Ceilings》，是一部多声部小说，令人想起利奥诺拉·卡林顿和乌妮卡·楚恩的作品。“叙事者”在布拉格一家精神病院接受戒瘾治疗，内心与外界、现实与梦境的界线渐渐模糊。困住自由渴望的墙壁和天花板竟豁然裂开，仿佛通往未知之境。哥哥和妹妹本是同一个人，性别在两者之间流转。布拉布佐娃天马行空的想像，道出了“走出自我”、与他人相交有多难。这个纷繁的世界偏偏要求我们这样做，哪怕自身也充满矛盾。','2013年获Magnesia Litera 年度散文作品奖的《Ceilings》，是一部多声部小说，令人想起利奥诺拉·卡林顿和乌妮卡·楚恩的作品。“叙事者”在布拉格一家精神病院接受戒瘾治疗，内心与外界、现实与梦境的界线渐渐模糊。困住自由渴望的墙壁和天花板竟豁然裂开，仿佛通往未知之境。哥哥和妹妹本是同一个人，性别在两者之间流转。布拉布佐娃天马行空的想像，道出了“走出自我”、与他人相交有多难。这个纷繁的世界偏偏要求我们这样做，哪怕自身也充满矛盾。《Ceilings》由特蕾扎·韦韦尔卡·诺维茨卡从捷克文译出，Twisted Spoon Press 于2025年出版。',NULL,'Ceilings');
INSERT INTO _elnBooks VALUES('eln2027BookDE','zJJawV9ay56p','Hey, Good Morning, How Are You?','9780241772683','Juno Isabella Flock is a dancer and performance artist who spends her days caring for her ailing husband, and her nights chatting to love scammers online. She’s aware of the risks these men pose – she’s watched a documentary about them – but she’s also discovered a heady freedom in these online conversations, and the things they allow her to say.

When Juno meets Owen_Wilson223 – or, to use his real name, Benu - she senses an immediate connection between them, even though they''re separated by thousands of miles. Gradually, they reveal more and more about themselves to each other: about their real selves, and about who they really want to be. And just as Juno sees through Benu’s lies, he sees through hers too.


Hey, Good Morning, How Are You? is a whirlwind of a novel. It’s about yearning to stay young while age marches on; it’s about how to stay truthful while the internet changes everything; it’s about love and desire in all their many, conflicting forms. And most of all, it’s a novel about the way we are all connected, by the same constellations and the same night sky, however different our circumstances.','Juno Isabella Flock is a dancer and performance artist who spends her days caring for her ailing husband, and her nights chatting to love scammers online. She’s aware of the risks these men pose – she’s watched a documentary about them – but she’s also discovered a heady freedom in these online conversations, and the things they allow her to say.

When Juno meets Owen_Wilson223 – or, to use his real name, Benu - she senses an immediate connection between them, even though they''re separated by thousands of miles. Gradually, they reveal more and more about themselves to each other: about their real selves, and about who they really want to be. And just as Juno sees through Benu’s lies, he sees through hers too.

Hey, Good Morning, How Are You? is a whirlwind of a novel. It’s about yearning to stay young while age marches on; it’s about how to stay truthful while the internet changes everything; it’s about love and desire in all their many, conflicting forms. And most of all, it’s a novel about the way we are all connected, by the same constellations and the same night sky, however different our circumstances.','Print Art Contemporary, SG03-07, Block A, PMQ, 35 Aberdeen St, Central');
INSERT INTO _elnCopy VALUES('eln2027BookDE','zh-hant','舞者兼行為藝術家朱諾白天照顧病重的丈夫，晚上與網上愛情騙子聊天。明知風險，她仍享受暢所欲言的自由。她與遠在千里之外的貝努一拍即合。小說探討衰老與青春、網絡時代的真誠，以及愛與慾望的矛盾。處境迥異的人仰望的仍是同一片星空。','朱諾·伊莎貝拉·弗洛克是舞者，也是行為藝術家。白天，她照顧病重的丈夫，夜裏則上網跟愛情騙子聊天。她看過介紹這些人的紀錄片，深知箇中風險。可是在網上交談時，她能說出平日說不出口的話，那份自由令她陶醉。

遇上網名 Owen_Wilson223、真名貝努的男子時，儘管相隔千里，朱諾立刻感到彼此心意相通。兩人慢慢向對方透露更多，說起自己真實的面貌，也說起內心渴望成為的人。朱諾看穿了貝努的謊言，貝努也看穿了她的。

《Hey, Good Morning, How Are You?》讀來如一陣旋風。它寫歲月催人老時對青春的眷戀，寫互聯網改變一切之際如何保持真誠，也寫愛與慾望種種互相矛盾的形態。最重要的是，無論境遇多麼不同，同一片夜空、同樣的星座，始終把我們連在一起。',NULL,'中環鴨巴甸街35號元創方A座SG03至07室 Print Art Contemporary','Hey, Good Morning, How Are You?');
INSERT INTO _elnCopy VALUES('eln2027BookDE','zh-hans','舞者兼行为艺术家朱诺白天照顾病重的丈夫，晚上与网上爱情骗子聊天。明知风险，她仍享受畅所欲言的自由。她与远在千里之外的贝努一拍即合。小说探讨衰老与青春、网络时代的真诚，以及爱与欲望的矛盾。处境迥异的人仰望的仍是同一片星空。','朱诺·伊莎贝拉·弗洛克是舞者，也是行为艺术家。白天，她照顾病重的丈夫，夜里则上网跟爱情骗子聊天。她看过介绍这些人的纪录片，深知个中风险。可是在网上交谈时，她能说出平日说不出口的话，那份自由令她陶醉。

遇上网名 Owen_Wilson223、真名贝努的男子时，尽管相隔千里，朱诺立刻感到彼此心意相通。两人慢慢向对方透露更多，说起自己真实的面貌，也说起内心渴望成为的人。朱诺看穿了贝努的谎言，贝努也看穿了她的。

《Hey, Good Morning, How Are You?》读来如一阵旋风。它写岁月催人老时对青春的眷恋，写互联网改变一切之际如何保持真诚，也写爱与欲望种种互相矛盾的形态。最重要的是，无论境遇多么不同，同一片夜空、同样的星座，始终把我们连在一起。',NULL,'中环鸭巴甸街35号元创方A座SG03至07室 Print Art Contemporary','Hey, Good Morning, How Are You?');
INSERT INTO _elnBooks VALUES('eln2027Slot02','zJJawV9ay56p','Jacaranda','9782246831457','Milan grows up near Paris with a French father and a Rwandan mother who refuses to speak about her past. After a young Rwandan cousin visits France in 1994 and is abruptly sent back, Milan travels to Rwanda across several decades, uncovering buried family secrets and the generational aftermath of the 1994 genocide against the Tutsi.',NULL,'Parenthèses, 2F, Duke Wellington House, 14-24 Wellington St, Central');
INSERT INTO _elnCopy VALUES('eln2027Slot02','zh-hant','米蘭在巴黎附近長大，父親是法國人，來自盧旺達的母親從不談起往事。1994年，一名年幼的盧旺達親戚到訪法國後突然被送回。此後數十年間，米蘭多次前往盧旺達，揭開家族秘密，以及1994年針對圖西族的種族滅絕如何影響一代又一代人。',NULL,'米蘭在巴黎附近長大，父親是法國人，來自盧旺達的母親從不談起往事。1994年，一名年幼的盧旺達親戚到訪法國後突然被送回。此後數十年間，米蘭多次前往盧旺達，揭開家族秘密，以及1994年針對圖西族的種族滅絕如何影響一代又一代人。','中環威靈頓街14至24號威靈頓公爵大廈2樓 Parenthèses','法國');
INSERT INTO _elnCopy VALUES('eln2027Slot02','zh-hans','米兰在巴黎附近长大，父亲是法国人，来自卢旺达的母亲从不谈起往事。1994年，一名年幼的卢旺达亲戚到访法国后突然被送回。此后数十年间，米兰多次前往卢旺达，揭开家族秘密，以及1994年针对图西族的种族灭绝如何影响一代又一代人。',NULL,'米兰在巴黎附近长大，父亲是法国人，来自卢旺达的母亲从不谈起往事。1994年，一名年幼的卢旺达亲戚到访法国后突然被送回。此后数十年间，米兰多次前往卢旺达，揭开家族秘密，以及1994年针对图西族的种族灭绝如何影响一代又一代人。','中环威灵顿街14至24号威灵顿公爵大厦2楼 Parenthèses','法国');
INSERT INTO _elnBooks VALUES('eln2027Slot04','zJJawV9ay56p','Herscht 07769','9780811231534','The gentle giant Florian Herscht has a problem: having faithfully attended Herr Köhler’s adult education classes in physics, he is convinced that disaster is imminent. And so he embarks upon a one-sided correspondence with Chancellor Angela Merkel, to convince her of the danger of the complete destruction of all physical matter. Florian works for the Boss (the head of a local neo-Nazi gang), who has taken him under his wing and gotten him work as a graffiti cleaner in the small eastern German town of Kana. The Boss is enraged by a graffiti artist who is defacing the various monuments to Johann Sebastian Bach in Thuringia with wolf emblems. A Bach fanatic and director of an amateur orchestra, the Boss is determined to catch the culprit with the help of his gang. Florian has no choice but to join the chase. Havoc ensues when real wolves are sighted in the area . . . Written in one cascading sentence with the power of atomic particles colliding, Krasznahorkai’s novel is a tour de force, a morality play, a blistering satire, a hilarious and devastating encapsulation of our helplessness at the moral and environmental dilemmas we face today.',NULL,'Wyndham Social, Social Commons, G/F, 33 Wyndham St, Central');
INSERT INTO _elnCopy VALUES('eln2027Slot04','zh-hant','溫和的大個子弗洛里安上過成人物理課後，深信災難迫在眉睫，於是不斷寫信給德國總理默克爾，警告一切物質即將毀滅。他在德國東部小鎮替新納粹團夥頭目清除塗鴉，被迫加入追捕行動，真狼的出現更令局面失控。小說以一個連綿不斷的長句，諷刺人們面對道德與環境困境時的無力感。','溫和的大個子弗洛里安·赫施特遇上了麻煩。他一堂不落地上完克勒先生的成人物理課，深信大禍臨頭，於是接連寫信給總理默克爾，想讓她相信世間一切物質都可能徹底毀滅，卻始終收不到回信。

弗洛里安替「老大」做事。這名新納粹團夥頭目收留了他，在德國東部小鎮卡納給他找了清除塗鴉的工作。有人在圖林根各處的巴赫紀念碑上噴上狼的圖案，惹得老大怒不可遏。他是巴赫的狂熱樂迷，又是業餘樂團指揮，決心帶手下捉住塗鴉的人。弗洛里安只好加入追捕。誰知附近竟有人看見真狼，頓時天下大亂……

克拉斯諾霍爾卡伊用一句奔瀉而下的長句寫完整部小說，威力如原子微粒碰撞。這齣技藝非凡的道德劇諷刺辛辣，令人捧腹又痛徹心扉，道盡今天我們面對道德與環境兩難時的無力感。',NULL,'中環雲咸街33號地下 Wyndham Social 公共空間','匈牙利');
INSERT INTO _elnCopy VALUES('eln2027Slot04','zh-hans','温和的大个子弗洛里安上过成人物理课后，深信灾难迫在眉睫，于是不断写信给德国总理默克尔，警告一切物质即将毁灭。他在德国东部小镇替新纳粹团伙头目清除涂鸦，被迫加入追捕行动，真狼的出现更令局面失控。小说以一个连绵不断的长句，讽刺人们面对道德与环境困境时的无力感。','温和的大个子弗洛里安·赫施特遇上了麻烦。他一堂不落地上完克勒先生的成人物理课，深信大祸临头，于是接连写信给总理默克尔，想让她相信世间一切物质都可能彻底毁灭，却始终收不到回信。

弗洛里安替“老大”做事。这名新纳粹团伙头目收留了他，在德国东部小镇卡纳给他找了清除涂鸦的工作。有人在图林根各处的巴赫纪念碑上喷上狼的图案，惹得老大怒不可遏。他是巴赫的狂热乐迷，又是业余乐团指挥，决心带手下捉住涂鸦的人。弗洛里安只好加入追捕。谁知附近竟有人看见真狼，顿时天下大乱……

克拉斯诺霍尔卡伊用一句奔泻而下的长句写完整部小说，威力如原子微粒碰撞。这出技艺非凡的道德剧讽刺辛辣，令人捧腹又痛彻心扉，道尽今天我们面对道德与环境两难时的无力感。',NULL,'中环云咸街33号地下 Wyndham Social 公共空间','匈牙利');
INSERT INTO _elnBooks VALUES('eln2027Slot05','zJJawV9ay56p','The Letter Carrier','9780593800911','Salento, Italy, June 1934: A coach stops in the main square of Lizzanello, a tight-knit village where everyone knows each other. A couple gets off: The man, Carlo, a child of the South, is happy to be back home after a long time away; the woman, Anna—his wife—is a stranger from the North. Carlo’s brother is there to meet them, and he and everyone else can’t help but notice that Anna is as beautiful as a Greek statue.

But Anna is not like the other wives. She doesn’t gossip or attend church. She reads books no one else has ever heard of, exploring ideas that some find threatening. She even wears pants, just like a man, and thinks a woman should have rights, just like a man.

There aren’t many options for a woman with Anna’s sensibilities, so when she learns that the post office is hiring, she leaps at the opportunity. A female letter carrier? It is unthinkable! But Anna passes the postal exam and soon becomes the invisible thread connecting the town as she delivers letters between clandestine lovers, families waiting to hear news of loves ones away at war, and even helping those who can’t read.

Letters connect people, and they convey information and emotion. But for some in Lizzanello, letters are too little and too late.

The Letter Carrier taps into the universal feeling of connection—and what happens when that connection perhaps comes at the wrong time.',NULL,NULL);
INSERT INTO _elnCopy VALUES('eln2027Slot05','zh-hant','1934年6月，卡洛帶着來自意大利北部的妻子安娜，回到南部家鄉利扎內洛。村裏人人相識，安娜卻與眾不同。她不愛閒談，不上教堂，喜愛讀書。送信的工作讓她走進村民的生活，為秘密相愛的人傳情，為等待戰地消息的家庭送信，也幫助不識字的人。有些聯繫卻來得太遲。','1934年6月，意大利薩倫托。利扎內洛村裏人人相識，關係緊密。一輛客車停在村中心的廣場，一對夫妻下了車。南方長大的卡洛久別還鄉，滿心歡喜，來自北方的妻子安娜卻人生路不熟。卡洛的兄弟來接他們，和所有人一樣，一眼便看到安娜美得像希臘雕像。

安娜跟別人家的太太很不一樣。她不說閒話，也不上教堂。她讀大家聞所未聞的書，探究一些讓人感到威脅的思想。她甚至像男人一樣穿長褲，認為女人也應享有同等權利。

像安娜這樣的女人沒有多少選擇，一聽說郵局招人，她立刻把握機會。女郵差？簡直不可思議！安娜卻通過了考試。她替秘密相戀的情侶傳情，為盼望前線親人音訊的家庭送信，還幫助不識字的人，漸漸成了串起全村的無形絲線。

信件聯繫人心，傳遞消息與情感。可對村裏一些人來說，信裏的話太少，來得也太遲。《The Letter Carrier》寫人人都懂的那份牽繫，也問這份牽繫若是來得不合時宜，會有甚麼後果。',NULL,NULL,'意大利');
INSERT INTO _elnCopy VALUES('eln2027Slot05','zh-hans','1934年6月，卡洛带着来自意大利北部的妻子安娜，回到南部家乡利扎内洛。村里人人相识，安娜却与众不同。她不爱闲谈，不上教堂，喜爱读书。送信的工作让她走进村民的生活，为秘密相爱的人传情，为等待战地消息的家庭送信，也帮助不识字的人。有些联系却来得太迟。','1934年6月，意大利萨伦托。利扎内洛村里人人相识，关系紧密。一辆客车停在村中心的广场，一对夫妻下了车。南方长大的卡洛久别还乡，满心欢喜，来自北方的妻子安娜却人生路不熟。卡洛的兄弟来接他们，和所有人一样，一眼便看到安娜美得像希腊雕像。

安娜跟别人家的太太很不一样。她不说闲话，也不上教堂。她读大家闻所未闻的书，探究一些让人感到威胁的思想。她甚至像男人一样穿长裤，认为女人也应享有同等权利。

像安娜这样的女人没有多少选择，一听说邮局招人，她立刻把握机会。女邮差？简直不可思议！安娜却通过了考试。她替秘密相恋的情侣传情，为盼望前线亲人音讯的家庭送信，还帮助不识字的人，渐渐成了串起全村的无形丝线。

信件联系人心，传递消息与情感。可对村里一些人来说，信里的话太少，来得也太迟。《The Letter Carrier》写人人都懂的那份牵系，也问这份牵系若是来得不合时宜，会有什么后果。',NULL,NULL,'意大利');
INSERT INTO _elnBooks VALUES('eln2027Slot06','zJJawV9ay56p','Land','9780593320648','The award-winning, bestselling author of Hamnet and The Marriage Portrait returns with a soaring historical novel set in Ireland in the years before and after the Great Hunger.

On a windswept peninsula stretching out into the Atlantic, Tomás and his reluctant son, Liam, are working for the great Ordnance Survey project to map the whole of Ireland. The year is 1865, and in a country not long since ravaged and emptied by the Great Hunger, the task is not an easy one. Tomás, however, is determined that his maps will be a record of the disaster.

The British soldiers in charge are due to arrive any day, expecting the work to be completed, but Tomás is unexpectedly sent off course by an unsettling encounter in a copse. His life, and the lives of those of his family, will never be the same again. Liam is terrified by the sudden change in his taciturn father. What was it that caused such cracks to open in Tomás, and how is Liam, aged only ten, going to finish the mapping and get them both home?

Land is a novel about separation and reunion, tragedy and recovery, colonization and rebellion. It is a story of buried treasure, overlapping lives, ancient woodland, persistent ghosts, a particularly loyal dog, and how, when it comes to both land and history, nothing ever goes away. As spellbinding and varied as the landscape that inspired it, Land is, above all, a story of survival, for our times and for all time.',NULL,'Bookazine Landmark, Shops 314-315, 3/F, Landmark Atrium, 15 Queen''s Road Central, Central, Hong Kong Island');
INSERT INTO _elnCopy VALUES('eln2027Slot06','zh-hant','故事橫跨愛爾蘭大饑荒前後。1865年，托馬斯和不情願的兒子利亞姆在大西洋畔風勢強勁的半島參與全國測繪。饑荒摧毀了無數家園，托馬斯決心讓地圖留下記錄。離散與重逢、殖民與反抗、埋藏的寶物、古老樹林與不散的幽靈，交織成一個關於土地、歷史與生存的故事。','《Hamnet》和《The Marriage Portrait》的得獎暢銷作家再度執筆，寫出一部氣勢磅礴的歷史小說，背景是大饑荒前後的愛爾蘭。

在一片伸入大西洋、狂風吹襲的半島上，托馬斯帶着不情願的兒子利亞姆，參與為全愛爾蘭繪製地圖的大型軍事測量工程。時值1865年，大饑荒剛蹂躪過這片土地，人口凋零，工作殊不容易。托馬斯卻決心讓地圖記下這場災難。

負責督工的英軍隨時會到，預期屆時工程已告完成。偏偏托馬斯在小樹林裏有了一次令人不安的遭遇，意外偏離原來的路線。他和家人的生活從此改變。向來沉默寡言的父親突然性情大變，令利亞姆驚恐萬分。究竟甚麼讓托馬斯的內心裂開這樣的縫隙？年僅十歲的利亞姆又要怎樣畫完地圖，帶着爸爸一起回家？

《Land》寫離散與重逢、悲劇與復元、殖民與反抗。故事裏有深埋的寶藏、交錯的人生、古老的林地、揮之不去的幽靈，還有一隻格外忠心的狗。無論是土地還是歷史，沒有甚麼會真正消失。這部小說如同啟發它的風景，變化萬千，令人着迷。歸根究柢，這是個關於生存的故事，屬於今天，也屬於每一個時代。',NULL,'香港島中環皇后大道中15號置地廣場中庭3樓314至315號舖 Bookazine','愛爾蘭');
INSERT INTO _elnCopy VALUES('eln2027Slot06','zh-hans','故事横跨爱尔兰大饥荒前后。1865年，托马斯和不情愿的儿子利亚姆在大西洋畔风势强劲的半岛参与全国测绘。饥荒摧毁了无数家园，托马斯决心让地图留下记录。离散与重逢、殖民与反抗、埋藏的宝物、古老树林与不散的幽灵，交织成一个关于土地、历史与生存的故事。','《Hamnet》和《The Marriage Portrait》的得奖畅销作家再度执笔，写出一部气势磅礴的历史小说，背景是大饥荒前后的爱尔兰。

在一片伸入大西洋、狂风吹袭的半岛上，托马斯带着不情愿的儿子利亚姆，参与为全爱尔兰绘制地图的大型军事测量工程。时值1865年，大饥荒刚蹂躏过这片土地，人口凋零，工作殊不容易。托马斯却决心让地图记下这场灾难。

负责督工的英军随时会到，预期届时工程已告完成。偏偏托马斯在小树林里有了一次令人不安的遭遇，意外偏离原来的路线。他和家人的生活从此改变。向来沉默寡言的父亲突然性情大变，令利亚姆惊恐万分。究竟什么让托马斯的内心裂开这样的缝隙？年仅十岁的利亚姆又要怎样画完地图，带着爸爸一起回家？

《Land》写离散与重逢、悲剧与复元、殖民与反抗。故事里有深埋的宝藏、交错的人生、古老的林地、挥之不去的幽灵，还有一只格外忠心的狗。无论是土地还是历史，没有什么会真正消失。这部小说如同启发它的风景，变化万千，令人着迷。归根究柢，这是个关于生存的故事，属于今天，也属于每一个时代。',NULL,'香港岛中环皇后大道中15号置地广场中庭3楼314至315号铺 Bookazine','爱尔兰');
INSERT INTO _elnBooks VALUES('eln2027Slot07','zJJawV9ay56p','Listen','9780143138464','A twisty, slow-burn mystery set in Paris and the Netherlands that has become a Dutch sensation

When you reach the final pages and grasp the full, bitter relevance of the title, you truly realize how masterfully this compelling book is constructed. The skillfully written, suspenseful narrative proves to be an intelligent, multi-layered reflection on memory and documentation, on seeing and being seen, on chance versus design, and on the ethics of art—specifically the appropriation of other people’s stories.

By the end, you are left with a lingering question: to what extent is this novel an act of revenge, and, as such, an example of the very unethical appropriation it purports to expose? Excellent, clever, profound. This novel is, without a doubt, in the top tier.',NULL,'Wyndham Social, Exhibition area, G/F, 33 Wyndham St, Central');
INSERT INTO _elnCopy VALUES('eln2027Slot07','zh-hant','這部以巴黎和荷蘭為背景的懸疑小說，情節緩緩展開，轉折不斷。直到最後幾頁，書名苦澀的含意才完全顯現。作品探討記憶與記錄、觀看與被觀看、偶然與安排，以及藝術家挪用他人故事的倫理。小說本身會否也是一場復仇，重演了它所揭露的行為？','這部以巴黎和荷蘭為背景的懸疑小說，情節迂迴，懸念慢慢升溫，在荷蘭引起轟動。

讀到最後幾頁，透徹領會書名那苦澀而深遠的含義，才真正明白這部引人入勝的小說結構多麼精妙。作者落筆老練，懸念迭起，層層深入地思考記憶與記錄、觀看與被觀看、偶然與刻意安排，以及藝術的倫理，尤其是挪用他人故事的問題。

合上書後，有個問題始終縈繞心頭。這部小說在多大程度上是一次復仇？若是如此，它本身會否恰好就是它聲稱要揭露的那種不道德的挪用？精彩、聰慧、深刻，毫無疑問是一流之作。',NULL,'中環雲咸街33號地下 Wyndham Social 展覽區','荷蘭');
INSERT INTO _elnCopy VALUES('eln2027Slot07','zh-hans','这部以巴黎和荷兰为背景的悬疑小说，情节缓缓展开，转折不断。直到最后几页，书名苦涩的含意才完全显现。作品探讨记忆与记录、观看与被观看、偶然与安排，以及艺术家挪用他人故事的伦理。小说本身会否也是一场复仇，重演了它所揭露的行为？','这部以巴黎和荷兰为背景的悬疑小说，情节迂回，悬念慢慢升温，在荷兰引起轰动。

读到最后几页，透彻领会书名那苦涩而深远的含义，才真正明白这部引人入胜的小说结构多么精妙。作者落笔老练，悬念迭起，层层深入地思考记忆与记录、观看与被观看、偶然与刻意安排，以及艺术的伦理，尤其是挪用他人故事的问题。

合上书后，有个问题始终萦绕心头。这部小说在多大程度上是一次复仇？若是如此，它本身会否恰好就是它声称要揭露的那种不道德的挪用？精彩、聪慧、深刻，毫无疑问是一流之作。',NULL,'中环云咸街33号地下 Wyndham Social 展览区','荷兰');
INSERT INTO _elnBooks VALUES('eln2027Slot08','zJJawV9ay56p','The Family','9781916806269','"There are no secrets in this family!" proclaims Damián, the father, triumphantly. A secular idealist obsessed with morality and order, he is blind to the cracks in his home’s foundations, the oppression that pervades it, and the elaborate fictions his wife and four children devise to survive it. While he quotes Gandhi and expounds on the virtues of education, charity and thrift, the children retreat into humiliated compliance or seek freedom in the most dangerous of places.
Through a mosaic of interlinked tales, spanning decades, acclaimed Spanish author Sara Mesa turns her unflinching gaze to the family as institution: the ideologies that shape it, the silences that undermine it, and the authority you can never quite escape.',NULL,'Spanish World, Room 404, 4F, Lap Fai Building, 6-8 Pottinger Street, Central');
INSERT INTO _elnCopy VALUES('eln2027Slot08','zh-hant','父親達米安自豪地宣稱家中沒有秘密。他執着於道德和秩序，卻看不見家裏的壓迫，也不了解妻子和四個孩子為了生存編造的故事。他引用甘地，宣揚教育、慈善和節儉，孩子們卻只能屈從或到危險的地方尋找自由。跨越數十年的故事，揭示家庭背後的思想、沉默和權威。','「我們家沒有秘密！」父親達米安得意地宣告。他是個不信教的理想主義者，執着於道德和秩序，卻看不見家庭根基的裂縫、無處不在的壓迫，還有妻子和四個孩子為了生存而精心編造的謊言。他一邊引述甘地的話，大談教育、慈善和節儉的好處，孩子們卻只能忍辱順從，或到最危險的地方尋求自由。

西班牙著名作家薩拉·梅薩將跨越數十年的故事一塊塊拼合起來，毫不迴避地審視家庭這個制度，細看塑造它的意識形態、侵蝕它的沉默，以及人始終無法徹底擺脫的權威。',NULL,'中環砵典乍街6至8號立輝大廈4樓404室 Spanish World','西班牙');
INSERT INTO _elnCopy VALUES('eln2027Slot08','zh-hans','父亲达米安自豪地宣称家中没有秘密。他执着于道德和秩序，却看不见家里的压迫，也不了解妻子和四个孩子为了生存编造的故事。他引用甘地，宣扬教育、慈善和节俭，孩子们却只能屈从或到危险的地方寻找自由。跨越数十年的故事，揭示家庭背后的思想、沉默和权威。','“我们家没有秘密！”父亲达米安得意地宣告。他是个不信教的理想主义者，执着于道德和秩序，却看不见家庭根基的裂缝、无处不在的压迫，还有妻子和四个孩子为了生存而精心编造的谎言。他一边引述甘地的话，大谈教育、慈善和节俭的好处，孩子们却只能忍辱顺从，或到最危险的地方寻求自由。

西班牙著名作家萨拉·梅萨将跨越数十年的故事一块块拼合起来，毫不回避地审视家庭这个制度，细看塑造它的意识形态、侵蚀它的沉默，以及人始终无法彻底摆脱的权威。',NULL,'中环砵典乍街6至8号立辉大厦4楼404室 Spanish World','西班牙');
INSERT INTO _elnBooks VALUES('eln2027Slot09','zJJawV9ay56p','Felix Austria','9780674291393','At the turn of the twentieth century, two young women find themselves in Stanyslaviv under Austro-Hungarian rule. Adela, the daughter of a wealthy German doctor, and Stefania, her orphan Ukrainian servant, could not be further apart socially and economically; but their fates intertwine in the cityscape of the late Habsburg Empire, densely inhabited by Ukrainians, Poles, Germans, and Jews for centuries. The intricate relationship between the two women—told by an unreliable narrator—unfolds against the backdrop of a rich ethnic, social, and cultural fabric that seems almost implausible to today’s reader who knows it to be irretrievably lost.

In Felix Austria, Sophia Andrukhovych uses techniques from Gothic literature to reconstruct with astonishing detail the atmosphere and the everyday life of Stanyslaviv. As if foreshadowing the wars to come and their devastation, the city’s population delights in earthly pleasures: extravagant dinner parties and receptions, mass celebrations, exotic theater performances, art exhibitions, glitzy shows of stars and starlets from near and far, local rituals of soap making, competition among fashionable dames, and much more. Felix Austria is a must-read for all those who seek to understand Ukraine’s deep ties with Western Europe and its struggle to break away from Russia’s orbit.',NULL,'Bookazine Social, 03-07, G/F, Parade Ground, Tai Kwun, 10 Hollywood Road, Central');
INSERT INTO _elnCopy VALUES('eln2027Slot09','zh-hant','二十世紀之交，在奧匈帝國統治下的斯坦尼斯拉維夫，富裕德國醫生的女兒阿黛拉和烏克蘭孤女兼女傭斯特法妮婭，雖然身分懸殊，命運卻緊緊相連。透過不可靠的敘述者，讀者走進烏克蘭人、波蘭人、德國人和猶太人共同生活的城市，從宴會、戲劇和日常習俗看見烏克蘭與西歐的深厚聯繫。','二十世紀之交，兩個年輕女子在奧匈帝國統治下的斯坦尼斯拉維夫相遇。阿黛拉是富有的德國醫生之女，服侍她的斯特凡妮婭則是烏克蘭孤兒。兩人的社會地位和經濟境況天差地遠，命運卻在這座哈布斯堡帝國晚期的城市裏交纏。數百年來，烏克蘭人、波蘭人、德國人和猶太人聚居於此。一位不可靠的敘事者，娓娓道出兩人錯綜複雜的關係。交織其間的族群、社會與文化如此豐富，今天的讀者明知這一切已一去不返，幾乎難以相信它曾經存在。

索菲婭·安德魯霍維奇在《Felix Austria》中借用哥德小說的手法，以驚人的細節重現城裏的氣氛和日常生活。彷彿預感到戰爭與浩劫將至，居民盡情享受人間歡樂。奢華的晚宴和酒會、全民慶典、異國風情的戲劇、美術展覽、遠近大小明星的華麗演出、本地製皂儀式、時髦女士之間的較量，數之不盡。想了解烏克蘭與西歐的深厚淵源，以及它為掙脫俄羅斯勢力範圍所作的努力，這部小說值得一讀。',NULL,'中環荷李活道10號大館檢閱廣場地下03至07號舖 Bookazine Social','烏克蘭');
INSERT INTO _elnCopy VALUES('eln2027Slot09','zh-hans','二十世纪之交，在奥匈帝国统治下的斯坦尼斯拉维夫，富裕德国医生的女儿阿黛拉和乌克兰孤女兼女佣斯特法妮娅，虽然身分悬殊，命运却紧紧相连。透过不可靠的叙述者，读者走进乌克兰人、波兰人、德国人和犹太人共同生活的城市，从宴会、戏剧和日常习俗看见乌克兰与西欧的深厚联系。','二十世纪之交，两个年轻女子在奥匈帝国统治下的斯坦尼斯拉维夫相遇。阿黛拉是富有的德国医生之女，服侍她的斯特凡妮娅则是乌克兰孤儿。两人的社会地位和经济境况天差地远，命运却在这座哈布斯堡帝国晚期的城市里交缠。数百年来，乌克兰人、波兰人、德国人和犹太人聚居于此。一位不可靠的叙事者，娓娓道出两人错综复杂的关系。交织其间的族群、社会与文化如此丰富，今天的读者明知这一切已一去不返，几乎难以相信它曾经存在。

索菲娅·安德鲁霍维奇在《Felix Austria》中借用哥德小说的手法，以惊人的细节重现城里的气氛和日常生活。仿佛预感到战争与浩劫将至，居民尽情享受人间欢乐。奢华的晚宴和酒会、全民庆典、异国风情的戏剧、美术展览、远近大小明星的华丽演出、本地制皂仪式、时髦女士之间的较量，数之不尽。想了解乌克兰与西欧的深厚渊源，以及它为挣脱俄罗斯势力范围所作的努力，这部小说值得一读。',NULL,'中环荷李活道10号大馆检阅广场地下03至07号铺 Bookazine Social','乌克兰');
INSERT INTO _elnBooks VALUES('elnBook00001','vli8hfmD-XEZ','Add Cyanide to Taste','9786500263886','A sinister cook, a cursed cake, and a casual dinner between neighbours that goes murderously wrong. This collection of culinary mysteries ascends the jagged culinary heights you''ve hungered to explore but could never find on a map: a family business that depends on a cursed recipe, a remote mountain village harbouring a suspicious cook, a house ghost with a peculiar appetite. As the characters swoon over every unforgettable mouthful and sometimes bite off more than they can chew, you''ll find yourself asking: What would I be willing to pay for the meal of a lifetime? Fourteen short stories and thirteen recipes will chill, thrill and entertain. They range from thrillers and mysteries to ghost stories. If feasting on culinary noir leaves you hungry, extend your pleasure by preparing the dishes featured in the stories. Most recipes are vegetarian. All recipes provided are cyanide-free.','A sinister cook, a cursed cake, and a casual dinner between neighbours that goes murderously wrong. This collection of culinary mysteries ascends the jagged culinary heights you''ve hungered to explore but could never find on a map: a family business that depends on a cursed recipe, a remote mountain village harbouring a suspicious cook, a house ghost with a peculiar appetite. As the characters swoon over every unforgettable mouthful and sometimes bite off more than they can chew, you''ll find yourself asking: What would I be willing to pay for the meal of a lifetime? Fourteen short stories and thirteen recipes will chill, thrill and entertain. They range from thrillers and mysteries to ghost stories. If feasting on culinary noir leaves you hungry, extend your pleasure by preparing the dishes featured in the stories. Most recipes are vegetarian. All recipes provided are cyanide-free.','The Siberian, 29 Des Voeux Rd, Central');
INSERT INTO _elnCopy VALUES('elnBook00001','zh-hant','陰森的廚師、受詛咒的蛋糕，還有演變成命案的鄰里晚餐。十四篇融合驚悚、推理和鬼故事的美食短篇，配上十三道食譜，讓人不禁自問，為了畢生難忘的一餐，願意付出甚麼代價？大部分食譜是素食，全部不含山埃。','一個陰森的廚師，一個中了詛咒的蛋糕，一頓鬧出人命的鄰里便飯。這部美食推理小說集帶你攀上險峻的美食高峰，這些地方讓你心馳神往，卻從來不見於地圖。一門靠詛咒食譜維生的家族生意，一座藏着可疑廚師的偏遠山村，還有一隻胃口古怪的宅鬼。看着書中人為每一口難忘的滋味傾倒，有時也貪多嚼不爛，你會忍不住自問，為了一生難逢的盛宴，我肯付出甚麼代價？

十四篇故事，十三道食譜，從驚悚、推理到鬼故事，令人毛骨悚然，又大呼過癮。黑色美食小說讀完還意猶未盡？不妨親手做做書中的菜。大部分是素菜，全部不含氰化物。',NULL,'中環德輔道中29號 The Siberian','Add Cyanide to Taste');
INSERT INTO _elnCopy VALUES('elnBook00001','zh-hans','阴森的厨师、受诅咒的蛋糕，还有演变成命案的邻里晚餐。十四篇融合惊悚、推理和鬼故事的美食短篇，配上十三道食谱，让人不禁自问，为了毕生难忘的一餐，愿意付出甚么代价？大部分食谱是素食，全部不含山埃。','一个阴森的厨师，一个中了诅咒的蛋糕，一顿闹出人命的邻里便饭。这部美食推理小说集带你攀上险峻的美食高峰，这些地方让你心驰神往，却从来不见于地图。一门靠诅咒食谱维生的家族生意，一座藏着可疑厨师的偏远山村，还有一只胃口古怪的宅鬼。看着书中人为每一口难忘的滋味倾倒，有时也贪多嚼不烂，你会忍不住自问，为了一生难逢的盛宴，我肯付出什么代价？

十四篇故事，十三道食谱，从惊悚、推理到鬼故事，令人毛骨悚然，又大呼过瘾。黑色美食小说读完还意犹未尽？不妨亲手做做书中的菜。大部分是素菜，全部不含氰化物。',NULL,'中环德辅道中29号 The Siberian','Add Cyanide to Taste');
INSERT INTO _elnBooks VALUES('elnBook00002','vli8hfmD-XEZ','A Brief History of Living Forever','9780316463188','When Adéla contracts a terminal illness, her thoughts turn to Tereza, the daughter she gave up at birth, forty years earlier. Leaving behind her moody, grown son, Roman, in their rural Czech village, she tracks down her daughter in New York City. But the America of 2029, with its authoritarian government and closed borders, is a different place from the country she experienced as a young woman, when she eloped with a filmmaker and starred in his cult sci-fi movie. Tereza, the star researcher for a secretive biotech company hellbent on discovering the key to immortality, is overjoyed to reunite with her mother. But before she can find a cure, her mother dies mysteriously and is whisked away to a mass grave for undocumented immigrants in the swampy Florida wastelands. Distraught, Tereza travels to the Czech Republic to convince Roman, the brother she''s never met, to defy the law and the odds and return their mother''s remains to Czech soil. Narrated from the beyond by Adéla, A Brief History of Living Forever is a high-wire act of storytelling that demonstrates once more Jaroslav Kalfař''s endless powers of invention. By turns insightful, moving, and funny, the novel blends an immigrant mother''s heartbreaking journey through the American dream with her children''s quest to reclaim her from a country that would erase any record of her existence. Above all, it is a reminder that neither space nor time can sever our connection to the ones we love.','When Adéla contracts a terminal illness, her thoughts turn to Tereza, the daughter she gave up at birth, forty years earlier. Leaving behind her moody, grown son, Roman, in their rural Czech village, she tracks down her daughter in New York City. But the America of 2029, with its authoritarian government and closed borders, is a different place from the country she experienced as a young woman, when she eloped with a filmmaker and starred in his cult sci-fi movie. Tereza, the star researcher for a secretive biotech company hellbent on discovering the key to immortality, is overjoyed to reunite with her mother. But before she can find a cure, her mother dies mysteriously and is whisked away to a mass grave for undocumented immigrants in the swampy Florida wastelands. Distraught, Tereza travels to the Czech Republic to convince Roman, the brother she''s never met, to defy the law and the odds and return their mother''s remains to Czech soil. Narrated from the beyond by Adéla, A Brief History of Living Forever is a high-wire act of storytelling that demonstrates once more Jaroslav Kalfař''s endless powers of invention. By turns insightful, moving, and funny, the novel blends an immigrant mother''s heartbreaking journey through the American dream with her children''s quest to reclaim her from a country that would erase any record of her existence. Above all, it is a reminder that neither space nor time can sever our connection to the ones we love.','Mount Zero Books, 6 Tai Ping Shan St, Sheung Wan');
INSERT INTO _elnCopy VALUES('elnBook00002','zh-hant','阿黛拉身患絕症，想起四十年前出生便送人的女兒特蕾莎。她離開捷克鄉村的兒子，到紐約尋找女兒。然而2029年的美國已經封閉邊境，與她年輕時私奔並演出科幻電影的地方截然不同。母親追尋美國夢，兒女則努力從一個企圖抹去她一切痕跡的國家找回她。','得知自己身患絕症，阿黛拉想起四十年前一出生就送給別人撫養的女兒特蕾莎。她把喜怒無常的成年兒子羅曼留在捷克鄉下，獨自到紐約找到女兒。年輕時，她曾跟一位電影導演私奔，在他那部廣受影迷追捧的科幻片裏擔綱主演。如今是2029年，美國政府專制，邊境封閉，早已不是她記憶中的模樣。

特蕾莎是一家神秘生物科技公司的明星研究員，公司一心要解開長生之謎。她喜出望外，卻還沒來得及找到治療方法，母親就離奇身亡，遺體迅即被運到佛羅里達州荒涼的沼澤地，葬在無證移民的亂葬崗。悲痛欲絕的特蕾莎遠赴捷克，說服素未謀面的兄弟羅曼，冒着犯法的風險，排除萬難，把母親的遺骨帶回故土。

阿黛拉從陰間娓娓道來。《A Brief History of Living Forever》這場走鋼索般的敘事，再次展現雅羅斯拉夫·卡爾法日無窮的想像力。小說時而深刻，時而感人，時而幽默，交織着移民母親追尋美國夢的心酸過程，和兒女從一個想抹去她一切痕跡的國家尋回她的旅程。它尤其提醒我們，時空都割不斷我們與摯愛之人的牽絆。',NULL,'上環太平山街6號見山書店','A Brief History of Living Forever');
INSERT INTO _elnCopy VALUES('elnBook00002','zh-hans','阿黛拉身患绝症，想起四十年前出生便送人的女儿特蕾莎。她离开捷克乡村的儿子，到纽约寻找女儿。然而2029年的美国已经封闭边境，与她年轻时私奔并演出科幻电影的地方截然不同。母亲追寻美国梦，儿女则努力从一个企图抹去她一切痕迹的国家找回她。','得知自己身患绝症，阿黛拉想起四十年前一出生就送给别人抚养的女儿特蕾莎。她把喜怒无常的成年儿子罗曼留在捷克乡下，独自到纽约找到女儿。年轻时，她曾跟一位电影导演私奔，在他那部广受影迷追捧的科幻片里担纲主演。如今是2029年，美国政府专制，边境封闭，早已不是她记忆中的模样。

特蕾莎是一家神秘生物科技公司的明星研究员，公司一心要解开长生之谜。她喜出望外，却还没来得及找到治疗方法，母亲就离奇身亡，遗体迅即被运到佛罗里达州荒凉的沼泽地，葬在无证移民的乱葬岗。悲痛欲绝的特蕾莎远赴捷克，说服素未谋面的兄弟罗曼，冒着犯法的风险，排除万难，把母亲的遗骨带回故土。

阿黛拉从阴间娓娓道来。《A Brief History of Living Forever》这场走钢索般的叙事，再次展现雅罗斯拉夫·卡尔法日无穷的想像力。小说时而深刻，时而感人，时而幽默，交织着移民母亲追寻美国梦的心酸过程，和儿女从一个想抹去她一切痕迹的国家寻回她的旅程。它尤其提醒我们，时空都割不断我们与挚爱之人的牵绊。',NULL,'上环太平山街6号见山书店','A Brief History of Living Forever');
INSERT INTO _elnBooks VALUES('elnBook00003','vli8hfmD-XEZ','About People','9781642861334','Fleeing stay-at-home orders in the big city, Dora and her dog move to the countryside to sit out the pandemic. She knows that Bracken, a village in the middle of nowhere, isn''t the idyll most city dwellers dream of, but she''s desperate for space and a change of scene. The quaint old house she''s saved up for needs works, weeds have taken over the yard, and her skinhead neighbor fits all the stereotypes. Just what is Dora really looking for? Distance from her boyfriend Robert, whose climate activism has crossed into obession? Refuge from her iner turmoil? As Dora tries to keep her demons in check, unexpected things start happening all around her. Juli Zeh''s epic novel explores our present predicaments, biases, weaknesses, and fears, but - above all - it reveals the strengths that come to light when we dare to be human.','Fleeing stay-at-home orders in the big city, Dora and her dog move to the countryside to sit out the pandemic. She knows that Bracken, a village in the middle of nowhere, isn''t the idyll most city dwellers dream of, but she''s desperate for space and a change of scene. The quaint old house she''s saved up for needs works, weeds have taken over the yard, and her skinhead neighbor fits all the stereotypes. Just what is Dora really looking for? Distance from her boyfriend Robert, whose climate activism has crossed into obession? Refuge from her iner turmoil? As Dora tries to keep her demons in check, unexpected things start happening all around her. Juli Zeh''s epic novel explores our present predicaments, biases, weaknesses, and fears, but - above all - it reveals the strengths that come to light when we dare to be human.','Print Art Contemporary, PMQ, 35 Aberdeen St, Central');
INSERT INTO _elnCopy VALUES('elnBook00003','zh-hant','為逃離疫情期間的居家令，朵拉帶着狗搬到偏遠鄉村。老屋失修，院子雜草叢生，隔壁住着光頭黨人。她想逃離男友近乎狂熱的氣候行動，還是內心的不安？接連發生的意外，讓人看見偏見、恐懼和弱點，也看見勇於面對彼此時展現的力量。','為躲開大城市的居家令，朵拉帶着狗搬到鄉間，打算等疫情過去。她知道偏僻的布拉肯村遠非城裏人夢想的田園樂土，可她太需要一點空間，太想換個環境了。攢錢買來的雅緻老屋亟待修葺，院子雜草叢生，隔壁的光頭黨分子跟刻板印象一模一樣。

朵拉究竟在尋找甚麼？男友羅伯特投身氣候運動已近乎着魔，她想跟他拉開距離？還是想躲避內心的紛擾？當她努力壓下心魔，身邊卻接連發生意想不到的事。尤莉·策這部氣勢恢宏的小說探問當下的困境、偏見、弱點與恐懼，尤其讓我們看到，當我們敢於展露人性時，會迸發怎樣的力量。',NULL,'中環鴨巴甸街35號元創方 Print Art Contemporary','About People');
INSERT INTO _elnCopy VALUES('elnBook00003','zh-hans','为逃离疫情期间的居家令，朵拉带着狗搬到偏远乡村。老屋失修，院子杂草丛生，隔壁住着光头党人。她想逃离男友近乎狂热的气候行动，还是内心的不安？接连发生的意外，让人看见偏见、恐惧和弱点，也看见勇于面对彼此时展现的力量。','为躲开大城市的居家令，朵拉带着狗搬到乡间，打算等疫情过去。她知道偏僻的布拉肯村远非城里人梦想的田园乐土，可她太需要一点空间，太想换个环境了。攒钱买来的雅致老屋亟待修葺，院子杂草丛生，隔壁的光头党成员跟刻板印象一模一样。

朵拉究竟在寻找什么？男友罗伯特投身气候运动已近乎着魔，她想跟他拉开距离？还是想躲避内心的纷扰？当她努力压下心魔，身边却接连发生意想不到的事。尤莉·策这部气势恢宏的小说探问当下的困境、偏见、弱点与恐惧，尤其让我们看到，当我们敢于展露人性时，会迸发怎样的力量。',NULL,'中环鸭巴甸街35号元创方 Print Art Contemporary','About People');
INSERT INTO _elnBooks VALUES('elnBook00004','vli8hfmD-XEZ','Red Queen','9781529093674','Introducing Antonia Scott - the most compelling and original detective since Lisbeth Salander - in the international bestselling thriller that has taken the world by storm. Red Queenis the first book in a trilogy that has sold over 2 million copies in Spain, sold to seventeen countries, and is the basis of an Amazon streaming series to debut in 2023. Antonia Scott—the daughter of a British diplomat and a Spanish mother—has a gifted forensic mind, whose ability to reconstruct crimes and solve baffling murders is legendary. But after a personal trauma, she''s refused to continue her work or even leave her apartment. Jon Gutierrez, a police officer in Bilbao—disgraced, suspended, and about to face criminal charges—is offered a chance to salvage his career by a secretive organization that works in the shadows to direct criminal investigations of a highly sensitive nature. All he has to do is succeed where many others have failed: Convince a recalcitrant Antonia to come out of her self-imposed retirement, protecting her and helping her investigate a new, terrifying case. The case is a macabre, ritualistic murder—a teen-aged boy from a wealthy family whose body was found without a drop of blood left in it. But the murder is just the start. A high-ranking executive and daughter of one of the richest men in Spain is kidnapped, a crime which is tied to the previous murder. Behind them both is a hidden mastermind with even more sinister plans. And the only person with a chance to see the connections, solve the crimes and successfully match wits with the killer before tragedy strikes again...is Antonia Scott.','Introducing Antonia Scott - the most compelling and original detective since Lisbeth Salander - in the international bestselling thriller that has taken the world by storm. Red Queenis the first book in a trilogy that has sold over 2 million copies in Spain, sold to seventeen countries, and is the basis of an Amazon streaming series to debut in 2023. Antonia Scott—the daughter of a British diplomat and a Spanish mother—has a gifted forensic mind, whose ability to reconstruct crimes and solve baffling murders is legendary. But after a personal trauma, she''s refused to continue her work or even leave her apartment. Jon Gutierrez, a police officer in Bilbao—disgraced, suspended, and about to face criminal charges—is offered a chance to salvage his career by a secretive organization that works in the shadows to direct criminal investigations of a highly sensitive nature. All he has to do is succeed where many others have failed: Convince a recalcitrant Antonia to come out of her self-imposed retirement, protecting her and helping her investigate a new, terrifying case. The case is a macabre, ritualistic murder—a teen-aged boy from a wealthy family whose body was found without a drop of blood left in it. But the murder is just the start. A high-ranking executive and daughter of one of the richest men in Spain is kidnapped, a crime which is tied to the previous murder. Behind them both is a hidden mastermind with even more sinister plans. And the only person with a chance to see the connections, solve the crimes and successfully match wits with the killer before tragedy strikes again...is Antonia Scott.','Wyndham Social, 33 Wyndham St, Central');
INSERT INTO _elnCopy VALUES('elnBook00004','zh-hant','安東尼婭·斯科特的父親是英國外交官，母親是西班牙人。她擅長重構案發經過，破解離奇命案。一名富豪的女兒兼企業高層遭綁架，案件與此前的謀殺案相連。幕後主使另有陰謀，只有安東尼婭有望在悲劇重演前找出線索，與兇手鬥智。','自莉絲貝特·沙蘭德以來，難得有像安東尼婭·斯科特這樣獨特而引人入勝的偵探。這部風靡全球的驚悚小說《Red Queen》是三部曲的首作。系列在西班牙銷量逾二百萬冊，版權售至十七國，亞馬遜改編的串流劇集原定於2023年首播。

安東尼婭的父親是英國外交官，母親是西班牙人。她天生擅長鑑證分析，重構案發經過、偵破離奇命案的本領堪稱傳奇。一次創傷過後，她拒絕再工作，連家門也不肯踏出。畢爾包警員洪·古鐵雷斯身敗名裂，遭到停職，還將面臨刑事起訴。一個暗中指揮高度敏感刑事調查的神秘組織給他挽救事業的機會。他只須辦到許多人都辦不到的事，說服固執的安東尼婭復出，保護她，協助她調查一宗駭人的新案。

富家少年遭人以儀式般的手法殺害，屍體裏一滴血也沒留下。這只是開端。西班牙一位巨富的女兒、身居高位的企業主管遭綁架，兩案竟有關聯。幕後主腦還有更陰險的計劃。唯一有機會在悲劇重演前找出線索、破解兩案、智勝兇手的人，就是安東尼婭·斯科特。',NULL,'中環雲咸街33號 Wyndham Social','Red Queen');
INSERT INTO _elnCopy VALUES('elnBook00004','zh-hans','安东尼娅·斯科特的父亲是英国外交官，母亲是西班牙人。她擅长重构案发经过，破解离奇命案。一名富豪的女儿兼企业高层遭绑架，案件与此前的谋杀案相连。幕后主使另有阴谋，只有安东尼娅有望在悲剧重演前找出线索，与凶手斗智。','自莉丝贝特·沙兰德以来，难得有像安东尼娅·斯科特这样独特而引人入胜的侦探。这部风靡全球的惊悚小说《Red Queen》是三部曲的首作。系列在西班牙销量逾二百万册，版权售至十七国，亚马逊改编的流媒体剧集原定于2023年首播。

安东尼娅的父亲是英国外交官，母亲是西班牙人。她天生擅长鉴证分析，重构案发经过、侦破离奇命案的本领堪称传奇。一次创伤过后，她拒绝再工作，连家门也不肯踏出。毕尔包警员洪·古铁雷斯身败名裂，遭到停职，还将面临刑事起诉。一个暗中指挥高度敏感刑事调查的神秘组织给他挽救事业的机会。他只须办到许多人都办不到的事，说服固执的安东尼娅复出，保护她，协助她调查一宗骇人的新案。

富家少年遭人以仪式般的手法杀害，尸体里一滴血也没留下。这只是开端。西班牙一位巨富的女儿、身居高位的企业主管遭绑架，两案竟有关联。幕后主脑还有更阴险的计划。唯一有机会在悲剧重演前找出线索、破解两案、智胜凶手的人，就是安东尼娅·斯科特。',NULL,'中环云咸街33号 Wyndham Social','Red Queen');
INSERT INTO _elnBooks VALUES('elnBook00005','vli8hfmD-XEZ','The Clues in the Fjord','9781804188408','*WINNER OF THE 2025 PETRONA AWARD* *SHORTLISTED FOR THE CWA CRIME FICTION IN TRANSLATION DAGGER AWARD 2025* ''Satu Rämö''s Hildur series is a wildly successful publishing phenomenon that has put the genre of  Nordic blue on Europe''s literary map'' - The Guardian ''Atmospheric and startlingly original'' - Sunday Times Hildur Rúnarsdottir is the only police detective working on the isolated west coast of Iceland. She is desperate to forget her traumatic past by burying herself in her cases alongside her new trainee, Jakob Johanson. But Jakob''s life has its own complications, and it soon becomes clear that neither can run from their pasts for long. When a local man is found with his throat slit, underneath an avalanche that has buried much of the evidence, Hildur and Jakob must set their own problems aside and unravel the dark secrets to expose a killer . . .','*WINNER OF THE 2025 PETRONA AWARD* *SHORTLISTED FOR THE CWA CRIME FICTION IN TRANSLATION DAGGER AWARD 2025* ''Satu Rämö''s Hildur series is a wildly successful publishing phenomenon that has put the genre of  Nordic blue on Europe''s literary map'' - The Guardian ''Atmospheric and startlingly original'' - Sunday Times Hildur Rúnarsdottir is the only police detective working on the isolated west coast of Iceland. She is desperate to forget her traumatic past by burying herself in her cases alongside her new trainee, Jakob Johanson. But Jakob''s life has its own complications, and it soon becomes clear that neither can run from their pasts for long. When a local man is found with his throat slit, underneath an avalanche that has buried much of the evidence, Hildur and Jakob must set their own problems aside and unravel the dark secrets to expose a killer . . .','One Bite Design Studio, 50 Lok Ku Rd, Sheung Wan');
INSERT INTO _elnCopy VALUES('elnBook00005','zh-hant','希爾杜是冰島偏遠西海岸唯一的刑警。她與實習生雅各布埋首查案，卻都無法逃避過去。當地一名男子被割喉，雪崩掩埋了大部分證據。兩人必須暫時放下自己的煩惱，揭開秘密，找出兇手。','榮獲2025年佩特羅娜獎，入圍同年英國犯罪作家協會翻譯犯罪小說匕首獎決選。

「薩圖·拉默的希爾杜系列是轟動一時的出版奇蹟，讓『北歐藍調』在歐洲文壇佔有一席之地。」——《衛報》

「氛圍濃厚，創意驚人。」——《星期日泰晤士報》

希爾杜是冰島偏遠西海岸唯一的刑警。她和新來的實習生雅各布·約翰松埋首查案，一心想忘掉往日的創傷。但雅各布也有自己的難處，兩人很快發現，誰也無法長久逃避過去。一名當地男子被發現倒在雪崩的積雪下，喉嚨遭割開，大部分證據已被掩埋。希爾杜和雅各布只好暫時放下各自的煩惱，揭開陰暗的秘密，揪出兇手……',NULL,'上環樂古道50號 One Bite Design Studio','The Clues in the Fjord');
INSERT INTO _elnCopy VALUES('elnBook00005','zh-hans','希尔杜是冰岛偏远西海岸唯一的刑警。她与实习生雅各布埋首查案，却都无法逃避过去。当地一名男子被割喉，雪崩掩埋了大部分证据。两人必须暂时放下自己的烦恼，揭开秘密，找出凶手。','荣获2025年佩特罗娜奖，入围同年英国犯罪作家协会翻译犯罪小说匕首奖决选。

“萨图·拉默的希尔杜系列是轰动一时的出版奇迹，让‘北欧蓝调’在欧洲文坛占有一席之地。”——《卫报》

“氛围浓厚，创意惊人。”——《星期日泰晤士报》

希尔杜是冰岛偏远西海岸唯一的刑警。她和新来的实习生雅各布·约翰松埋首查案，一心想忘掉往日的创伤。但雅各布也有自己的难处，两人很快发现，谁也无法长久逃避过去。一名当地男子被发现倒在雪崩的积雪下，喉咙遭割开，大部分证据已被掩埋。希尔杜和雅各布只好暂时放下各自的烦恼，揭开阴暗的秘密，揪出凶手……',NULL,'上环乐古道50号 One Bite Design Studio','The Clues in the Fjord');
INSERT INTO _elnBooks VALUES('elnBook00006','vli8hfmD-XEZ','The Book of Mother',NULL,'Mom was a force of nature, and she had very little patience for the whiny complaints of delicate girls. She disinfected our wounds with 90° alcohol; apparently, Mercurochrome was for spoiled children. And then there was ether, in that cerulean blue bottle like the evening sky. That color was hers, that deep dark blue where the punch thrown at God gets lost. This first novel tells the story of the unconditional love binding a mother to her daughters, despite her flaws and failures. Yet the poetic and sultry writing of Violaine Huisman also carries the heartbreaking voice of a woman—first and foremost a woman—who has never stopped asserting her right to a dreamed life, to freedom.','Mom was a force of nature, and she had very little patience for the whiny complaints of delicate girls. She disinfected our wounds with 90° alcohol; apparently, Mercurochrome was for spoiled children. And then there was ether, in that cerulean blue bottle like the evening sky. That color was hers, that deep dark blue where the punch thrown at God gets lost. This first novel tells the story of the unconditional love binding a mother to her daughters, despite her flaws and failures. Yet the poetic and sultry writing of Violaine Huisman also carries the heartbreaking voice of a woman—first and foremost a woman—who has never stopped asserting her right to a dreamed life, to freedom.','Parenthèses bookstore, 14 Wellington St, Central');
INSERT INTO _elnCopy VALUES('elnBook00006','zh-hant','母親個性強悍，從不容忍女兒嬌氣的抱怨。她用高濃度酒精替孩子消毒傷口，那瓶盛着乙醚的深藍色玻璃瓶也成了女兒對她的記憶。這部處女作以詩意的筆觸描寫母女之間無條件的愛，以及一個有缺點、也曾失敗的女人如何始終堅持追求夢想與自由。','媽媽有股天崩地裂的氣勢，最受不了嬌滴滴的女孩哼哼唧唧地抱怨。她用九十度酒精給我們的傷口消毒，紅藥水嘛，顯然是給寵壞了的孩子用的。還有乙醚，裝在像暮色一般蔚藍的瓶子裏。那是她的顏色，那片幽深的藍，揮向上帝的拳頭就這樣沒入其中。

這部處女作寫一位母親縱有種種缺點和失誤，仍與女兒們以無條件的愛緊緊相繫。維奧萊娜·于斯曼充滿詩意、熾熱撩人的文字，也傳來一個女人令人心碎的聲音。她首先是個女人，從未停止爭取過夢想中生活的權利，爭取自由。',NULL,'中環威靈頓街14號 Parenthèses 書店','The Book of Mother');
INSERT INTO _elnCopy VALUES('elnBook00006','zh-hans','母亲个性强悍，从不容忍女儿娇气的抱怨。她用高浓度酒精替孩子消毒伤口，那瓶盛着乙醚的深蓝色玻璃瓶也成了女儿对她的记忆。这部处女作以诗意的笔触描写母女之间无条件的爱，以及一个有缺点、也曾失败的女人如何始终坚持追求梦想与自由。','妈妈有股天崩地裂的气势，最受不了娇滴滴的女孩哼哼唧唧地抱怨。她用九十度酒精给我们的伤口消毒，红药水嘛，显然是给宠坏了的孩子用的。还有乙醚，装在像暮色一般蔚蓝的瓶子里。那是她的颜色，那片幽深的蓝，挥向上帝的拳头就这样没入其中。

这部处女作写一位母亲纵有种种缺点和失误，仍与女儿们以无条件的爱紧紧相系。维奥莱娜·于斯曼充满诗意、炽热撩人的文字，也传来一个女人令人心碎的声音。她首先是个女人，从未停止争取过梦想中生活的权利，争取自由。',NULL,'中环威灵顿街14号 Parenthèses 书店','The Book of Mother');
INSERT INTO _elnBooks VALUES('elnBook00007','vli8hfmD-XEZ','Satantango','9780811220897','WINNER OF THE NOBEL PRIZE IN LITERATURE 2025 Already famous as the inspiration for the filmmaker Béla Tarr''s six-hour masterpiece, Satantango is proof, as the spellbinding, bleak, and hauntingly beautiful book has it, that “the devil has all the good times.” The story of Satantango, spread over a couple of days of endless rain, focuses on the dozen remaining inhabitants of an unnamed isolated hamlet: failures stuck in the middle of nowhere. Schemes, crimes, infidelities, hopes of escape, and above all trust and its constant betrayal are Krasznahorkai''s meat. “At the center of Satantango,” George Szirtes has said, “is the eponymous drunken dance, referred to here sometimes as a tango and sometimes as a csardas. It takes place at the local inn where everyone is drunk. . . . Their world is rough and ready, lost somewhere between the comic and tragic, in one small insignificant corner of the cosmos. Theirs is the dance of death.” “You know,” Mrs. Schmidt, a pivotal character, tipsily confides, “dance is my one weakness.”','WINNER OF THE NOBEL PRIZE IN LITERATURE 2025 Already famous as the inspiration for the filmmaker Béla Tarr''s six-hour masterpiece, Satantango is proof, as the spellbinding, bleak, and hauntingly beautiful book has it, that “the devil has all the good times.” The story of Satantango, spread over a couple of days of endless rain, focuses on the dozen remaining inhabitants of an unnamed isolated hamlet: failures stuck in the middle of nowhere. Schemes, crimes, infidelities, hopes of escape, and above all trust and its constant betrayal are Krasznahorkai''s meat. “At the center of Satantango,” George Szirtes has said, “is the eponymous drunken dance, referred to here sometimes as a tango and sometimes as a csardas. It takes place at the local inn where everyone is drunk. . . . Their world is rough and ready, lost somewhere between the comic and tragic, in one small insignificant corner of the cosmos. Theirs is the dance of death.” “You know,” Mrs. Schmidt, a pivotal character, tipsily confides, “dance is my one weakness.”','Wyndham Social, 33 Wyndham St, Central');
INSERT INTO _elnCopy VALUES('elnBook00007','zh-hant','連日大雨中，一個無名偏僻村莊只剩下十來個居民。他們被困原地，密謀、犯罪、背叛，仍盼望逃走。信任一次又一次落空，眾人在小酒館醉醺醺地跳起探戈般的舞步。這支死亡之舞，徘徊在荒謬與悲劇之間。','作者榮獲2025年諾貝爾文學獎。《Satantango》因啟發貝拉·塔爾拍出六小時的電影傑作而聞名。這部引人入迷、蒼涼而美得縈繞心頭的小說，恰好印證了書中那句話，「好時光都讓魔鬼享盡了。」

雨下個不停。短短幾天裏，故事聚焦在一個無名偏僻村落僅餘的十來名居民身上。他們都是困在荒郊的失意者。陰謀、罪行、不忠、逃離的希望，尤其是信任與一次次的背叛，都是克拉斯諾霍爾卡伊筆下的題材。

喬治·西爾泰什曾說，「《Satantango》的核心，就是書名所指的那場醉舞，書中時而稱它為探戈，時而稱它為查爾達什舞。舞會在村裏的小酒館舉行，人人都醉了……他們的世界粗陋簡樸，在宇宙一個微不足道的小角落裏，迷失於喜劇與悲劇之間。他們跳的是死亡之舞。」關鍵人物施密特太太醉眼矇矓地吐露心聲，「你知道嗎？跳舞是我唯一的弱點。」',NULL,'中環雲咸街33號 Wyndham Social','Satantango');
INSERT INTO _elnCopy VALUES('elnBook00007','zh-hans','连日大雨中，一个无名偏僻村庄只剩下十来个居民。他们被困原地，密谋、犯罪、背叛，仍盼望逃走。信任一次又一次落空，众人在小酒馆醉醺醺地跳起探戈般的舞步。这支死亡之舞，徘徊在荒谬与悲剧之间。','作者荣获2025年诺贝尔文学奖。《Satantango》因启发贝拉·塔尔拍出六小时的电影杰作而闻名。这部引人入迷、苍凉而美得萦绕心头的小说，恰好印证了书中那句话，“好时光都让魔鬼享尽了。”

雨下个不停。短短几天里，故事聚焦在一个无名偏僻村落仅余的十来名居民身上。他们都是困在荒郊的失意者。阴谋、罪行、不忠、逃离的希望，尤其是信任与一次次的背叛，都是克拉斯诺霍尔卡伊笔下的题材。

乔治·西尔泰什曾说，“《Satantango》的核心，就是书名所指的那场醉舞，书中时而称它为探戈，时而称它为查尔达什舞。舞会在村里的小酒馆举行，人人都醉了……他们的世界粗陋简朴，在宇宙一个微不足道的小角落里，迷失于喜剧与悲剧之间。他们跳的是死亡之舞。”关键人物施密特太太醉眼矇眬地吐露心声，“你知道吗？跳舞是我唯一的弱点。”',NULL,'中环云咸街33号 Wyndham Social','Satantango');
INSERT INTO _elnBooks VALUES('elnBook00008','vli8hfmD-XEZ','The Lake''s Water Is Never Sweet','9781954118669','The smell of algae and sand, of wet feathers. An ancient crater, now filled with water: on the shores of Lake Bracciano arrives, fleeing the indifference of Rome, Antonia''s family—Antonia, a courageous mother with a disabled husband and four children. Honest to the point of ferocity, she believes in the common good, yet wants to teach her daughter to expect nothing from others. And Gaia learns: not to complain, to dive into the lake even when the currents pull her downward, to read books instead of watching television, to hide her mobile phone in a shoebox and her unhappiness where no one can see it. But then, when the lake''s water seems sweeter and brighter, an unpredictable force springs from this young girl''s hands. Faced with injustice, Gaia responds with violence, carrying out her revenge with the determination of a mute deity. Her voice accompanies us through a youth that brushes against both drama and dream, posing searing questions. Her friends, her loves, her defiant gaze are destined to remain in our hearts, like the mysterious nativity scene on the bottom of the lake.','The smell of algae and sand, of wet feathers. An ancient crater, now filled with water: on the shores of Lake Bracciano arrives, fleeing the indifference of Rome, Antonia''s family—Antonia, a courageous mother with a disabled husband and four children. Honest to the point of ferocity, she believes in the common good, yet wants to teach her daughter to expect nothing from others. And Gaia learns: not to complain, to dive into the lake even when the currents pull her downward, to read books instead of watching television, to hide her mobile phone in a shoebox and her unhappiness where no one can see it. But then, when the lake''s water seems sweeter and brighter, an unpredictable force springs from this young girl''s hands. Faced with injustice, Gaia responds with violence, carrying out her revenge with the determination of a mute deity. Her voice accompanies us through a youth that brushes against both drama and dream, posing searing questions. Her friends, her loves, her defiant gaze are destined to remain in our hearts, like the mysterious nativity scene on the bottom of the lake.','La Biblioteca Italian Library Hong Kong, PMQ, 35 Aberdeen St, Central');
INSERT INTO _elnCopy VALUES('elnBook00008','zh-hant','安東尼婭帶着身有殘疾的丈夫和四個孩子離開冷漠的羅馬，來到布拉恰諾湖畔。她相信公共利益，卻教女兒蓋婭不要指望別人。蓋婭學會不抱怨、迎着暗流潛水、讀書，也學會以暴力報復不公。她親述介乎戲劇與夢境之間的青春、友誼和愛情。','水藻和沙粒的氣味，濕羽毛的氣味。遠古的火山口如今蓄滿湖水。為逃離羅馬的冷漠，勇敢的母親安東尼婭帶着身有殘疾的丈夫和四個孩子來到布拉恰諾湖畔。她正直得近乎嚴酷，相信眾人的福祉，卻又要女兒學會不對別人抱任何期望。

蓋婭果真學會了。不抱怨，哪怕暗流把她往下拽也要跳進湖裏，讀書而不看電視，把手機藏進鞋盒，把不快藏到誰也看不見的地方。偏偏在湖水似乎更甜、更明亮的時候，少女的雙手迸出一股難以預料的力量。面對不公，她以暴力回應，像沉默的神明一般決絕地復仇。她的聲音帶我們走過一段與戲劇和夢境擦肩而過的青春，提出灼人的問題。她的朋友、愛情和桀驁的眼神，注定像湖底神秘的耶穌降生佈景，留在我們心裏。',NULL,'中環鴨巴甸街35號元創方 La Biblioteca 香港意大利圖書館','The Lake''s Water Is Never Sweet');
INSERT INTO _elnCopy VALUES('elnBook00008','zh-hans','安东尼娅带着身有残疾的丈夫和四个孩子离开冷漠的罗马，来到布拉恰诺湖畔。她相信公共利益，却教女儿盖娅不要指望别人。盖娅学会不抱怨、迎着暗流潜水、读书，也学会以暴力报复不公。她亲述介乎戏剧与梦境之间的青春、友谊和爱情。','水藻和沙粒的气味，湿羽毛的气味。远古的火山口如今蓄满湖水。为逃离罗马的冷漠，勇敢的母亲安东尼娅带着身有残疾的丈夫和四个孩子来到布拉恰诺湖畔。她正直得近乎严酷，相信众人的福祉，却又要女儿学会不对别人抱任何期望。

盖娅果真学会了。不抱怨，哪怕暗流把她往下拽也要跳进湖里，读书而不看电视，把手机藏进鞋盒，把不快藏到谁也看不见的地方。偏偏在湖水似乎更甜、更明亮的时候，少女的双手迸出一股难以预料的力量。面对不公，她以暴力回应，像沉默的神明一般决绝地复仇。她的声音带我们走过一段与戏剧和梦境擦肩而过的青春，提出灼人的问题。她的朋友、爱情和桀骜的眼神，注定像湖底神秘的耶稣降生布景，留在我们心里。',NULL,'中环鸭巴甸街35号元创方 La Biblioteca 香港意大利图书馆','The Lake''s Water Is Never Sweet');
INSERT INTO _elnBooks VALUES('elnBook00009','vli8hfmD-XEZ','The Bee Sting','9780241984406','WINNER OF THE NERO BOOK AWARD FOR FICTION 2023 WINNER OF AN POST IRISH BOOK OF THE YEAR 2023 SHORTLISTED FOR THE BOOKER PRIZE 2023 SHORTLISTED FOR THE WRITERS'' PRIZE FOR FICTION 2024 The Barnes family are in trouble. Until recently they ran the biggest business in town, now they''re teetering on the brink of bankruptcy – and that''s just the start of their problems. Dickie and Imelda''s marriage is hanging by a thread; straight-A student Cass is careening off the rails; PJ is hopelessly in debt to the school bully. Meanwhile the ghosts of old mistakes are rising out of the past to meet them, but everyone''s too wrapped up in the present to see the danger looming . . . ''A tragicomic triumph. You won''t read a sadder, truer, funnier novel this year'' Guardian ''Generous, immersive, sharp-witted and devastating; the sort of novel that becomes a friend for life'' Financial Times ‘Paul Murray [is] the undisputed reigning champion of epic Irish tragicomedy’ Spectator ‘An instant classic’ Washington Post ‘[An] astute, remorselessly funny novel’ Daily Mirror ‘A wagyu steak of a novel . . . A classic in the mode of The Corrections’ The Times','WINNER OF THE NERO BOOK AWARD FOR FICTION 2023 WINNER OF AN POST IRISH BOOK OF THE YEAR 2023 SHORTLISTED FOR THE BOOKER PRIZE 2023 SHORTLISTED FOR THE WRITERS'' PRIZE FOR FICTION 2024 The Barnes family are in trouble. Until recently they ran the biggest business in town, now they''re teetering on the brink of bankruptcy – and that''s just the start of their problems. Dickie and Imelda''s marriage is hanging by a thread; straight-A student Cass is careening off the rails; PJ is hopelessly in debt to the school bully. Meanwhile the ghosts of old mistakes are rising out of the past to meet them, but everyone''s too wrapped up in the present to see the danger looming . . . ''A tragicomic triumph. You won''t read a sadder, truer, funnier novel this year'' Guardian ''Generous, immersive, sharp-witted and devastating; the sort of novel that becomes a friend for life'' Financial Times ‘Paul Murray [is] the undisputed reigning champion of epic Irish tragicomedy’ Spectator ‘An instant classic’ Washington Post ‘[An] astute, remorselessly funny novel’ Daily Mirror ‘A wagyu steak of a novel . . . A classic in the mode of The Corrections’ The Times','Bookazine Social, Tai Kwun, 10 Hollywood Rd, Central');
INSERT INTO _elnCopy VALUES('elnBook00009','zh-hant','巴恩斯一家曾經營鎮上最大的企業，如今瀕臨破產。迪基和伊梅爾達的婚姻岌岌可危，成績優異的卡絲逐漸失控，年幼的PJ則欠下校園惡霸一筆還不起的債。昔日陰影再次浮現，這個愛爾蘭家庭的危機演變成一場悲喜劇。','榮獲2023年尼祿圖書獎小說類及 An Post 愛爾蘭年度圖書獎，入圍2023年布克獎及2024年作家獎小說類決選。

巴恩斯一家麻煩大了。不久前他們還經營着鎮上最大的企業，如今卻瀕臨破產。這還只是開始。迪基和伊梅爾達的婚姻岌岌可危，成績全優的卡斯一路失控，PJ 欠了校園惡霸一筆怎也還不清的債。昔日犯下的錯誤如幽靈般向他們逼近，一家人卻忙於應付眼前的事，誰也看不見迫在眉睫的危險……

「悲喜劇的勝利。今年你讀不到比這更悲傷、更真實、更好笑的小說。」——《衛報》

「寬厚、引人入勝、機智敏銳，又令人心碎。這種小說會成為你一生的朋友。」——《金融時報》

「保羅·默里無疑是當今愛爾蘭史詩悲喜劇的王者。」——《旁觀者》

「一問世就成了經典。」——《華盛頓郵報》

「觀察入微，從頭到尾妙趣橫生。」——《每日鏡報》

「小說中的和牛扒……一部與《修正》同類的經典。」——《泰晤士報》',NULL,'中環荷李活道10號大館 Bookazine Social','The Bee Sting');
INSERT INTO _elnCopy VALUES('elnBook00009','zh-hans','巴恩斯一家曾经营镇上最大的企业，如今濒临破产。迪基和伊梅尔达的婚姻岌岌可危，成绩优异的卡丝逐渐失控，年幼的PJ则欠下校园恶霸一笔还不起的债。昔日阴影再次浮现，这个爱尔兰家庭的危机演变成一场悲喜剧。','荣获2023年尼禄图书奖小说类及 An Post 爱尔兰年度图书奖，入围2023年布克奖及2024年作家奖小说类决选。

巴恩斯一家麻烦大了。不久前他们还经营着镇上最大的企业，如今却濒临破产。这还只是开始。迪基和伊梅尔达的婚姻岌岌可危，成绩全优的卡斯一路失控，PJ 欠了校园恶霸一笔怎也还不清的债。昔日犯下的错误如幽灵般向他们逼近，一家人却忙于应付眼前的事，谁也看不见迫在眉睫的危险……

“悲喜剧的胜利。今年你读不到比这更悲伤、更真实、更好笑的小说。”——《卫报》

“宽厚、引人入胜、机智敏锐，又令人心碎。这种小说会成为你一生的朋友。”——《金融时报》

“保罗·默里无疑是当今爱尔兰史诗悲喜剧的王者。”——《旁观者》

“一问世就成了经典。”——《华盛顿邮报》

“观察入微，从头到尾妙趣横生。”——《每日镜报》

“小说中的和牛排……一部与《修正》同类的经典。”——《泰晤士报》',NULL,'中环荷李活道10号大馆 Bookazine Social','The Bee Sting');
INSERT INTO _elnBooks VALUES('elnBook00010','vli8hfmD-XEZ','Grand Hotel Europa','9780008375416','The Grand Hotel Europa is Europe in miniature: a baroque monument to fading grandeur where Dutch writer Ilja holes up to dissect his collapsed affair with tempestuous Italian art historian Clio, only to find the "European dream" itself under renovation by Chinese tycoon Mr. Wang—plastic orchids in crystal vases, busloads of tourists where princes once dined, and the aching question of whether heritage is being preserved or liquidated for international consumption. As Pfeijffer oscillates between erudite art-heist thrills and devastating wit, the novel captures the precise vertigo of watching history become a luxury commodity. Grand Hotel Europa is a razor-sharp elegy to cultural capital that asks whether Europe is checking out, or simply being renovated by its new owners.','The Grand Hotel Europa is Europe in miniature: a baroque monument to fading grandeur where Dutch writer Ilja holes up to dissect his collapsed affair with tempestuous Italian art historian Clio, only to find the "European dream" itself under renovation by Chinese tycoon Mr. Wang—plastic orchids in crystal vases, busloads of tourists where princes once dined, and the aching question of whether heritage is being preserved or liquidated for international consumption. As Pfeijffer oscillates between erudite art-heist thrills and devastating wit, the novel captures the precise vertigo of watching history become a luxury commodity. Grand Hotel Europa is a razor-sharp elegy to cultural capital that asks whether Europe is checking out, or simply being renovated by its new owners.','Habyt, 8 Wa In Fong West, Central');
INSERT INTO _elnCopy VALUES('elnBook00010','zh-hant','歐羅巴大酒店猶如歐洲的縮影。荷蘭作家伊利亞住進這座昔日奢華的巴洛克式酒店，反思與意大利藝術史學家克莉奧破裂的戀情。中國富商王先生正在翻新酒店，昔日王侯用餐的地方擠滿旅客。當歷史成為奢侈品，歐洲是在保存文化遺產，還是把它變賣給世界各地的遊客？','歐羅巴大酒店是歐洲的縮影，一座見證繁華消逝的巴洛克式紀念碑。荷蘭作家伊利亞躲進酒店，剖析自己與性情火爆的意大利藝術史家克莉奧如何情海翻波，卻發現中國富商王先生正在翻修「歐洲夢」。水晶花瓶裏插着塑膠蘭花，王公昔日用膳的地方迎來一車車遊客。令人痛心的疑問隨之而來，文化遺產究竟是在受保護，還是正被變賣，供世界各地的遊客消費？

菲佛爾在旁徵博引的藝術品劫案與犀利幽默之間來回穿梭，精準捕捉了目睹歷史淪為奢侈品的暈眩感。《Grand Hotel Europa》是獻給文化資本的一曲尖銳輓歌。歐洲要退房了嗎？還是新主人只想重新裝修？',NULL,'中環華賢坊西8號 Habyt','Grand Hotel Europa');
INSERT INTO _elnCopy VALUES('elnBook00010','zh-hans','欧罗巴大酒店犹如欧洲的缩影。荷兰作家伊利亚住进这座昔日奢华的巴洛克式酒店，反思与意大利艺术史学家克莉奥破裂的恋情。中国富商王先生正在翻新酒店，昔日王侯用餐的地方挤满旅客。当历史成为奢侈品，欧洲是在保存文化遗产，还是把它变卖给世界各地的游客？','欧罗巴大酒店是欧洲的缩影，一座见证繁华消逝的巴洛克式纪念碑。荷兰作家伊利亚躲进酒店，剖析自己与性情火爆的意大利艺术史家克莉奥如何情海翻波，却发现中国富商王先生正在翻修“欧洲梦”。水晶花瓶里插着塑料兰花，王公昔日用膳的地方迎来一车车游客。令人痛心的疑问随之而来，文化遗产究竟是在受保护，还是正被变卖，供世界各地的游客消费？

菲佛尔在旁征博引的艺术品劫案与犀利幽默之间来回穿梭，精准捕捉了目睹历史沦为奢侈品的晕眩感。《Grand Hotel Europa》是献给文化资本的一曲尖锐挽歌。欧洲要退房了吗？还是新主人只想重新装修？',NULL,'中环华贤坊西8号 Habyt','Grand Hotel Europa');
INSERT INTO _elnBooks VALUES('elnBook00011','vli8hfmD-XEZ','(IN)Visible','9781771838528','Diagnosed with Tourette''s syndrome as a teenager, Adam, now a 26-year-old freelance designer, attends his first meeting at a social support group. Here he meets Anna, a charity worker with a face hemangioma, Marta a TV anchor with alopecia, and Eva a make up artist with vitiligo. The following week he moves in with them. Shaped after the writer''s own experience of living with Tourette''s syndrome, Adam tries to move from self-inflicted invisibility to being visible―in his family, career, and personal life. Invisible is a book about what it means to be different. A book that encourages acceptance and tolerance. A book about fear and escape, about the necessity of being loved and accepted. It''s about the permanent struggle with your complexes and attempts to start loving yourself. It''s about hard stories. But also about big hearts.','Diagnosed with Tourette''s syndrome as a teenager, Adam, now a 26-year-old freelance designer, attends his first meeting at a social support group. Here he meets Anna, a charity worker with a face hemangioma, Marta a TV anchor with alopecia, and Eva a make up artist with vitiligo. The following week he moves in with them. Shaped after the writer''s own experience of living with Tourette''s syndrome, Adam tries to move from self-inflicted invisibility to being visible―in his family, career, and personal life. Invisible is a book about what it means to be different. A book that encourages acceptance and tolerance. A book about fear and escape, about the necessity of being loved and accepted. It''s about the permanent struggle with your complexes and attempts to start loving yourself. It''s about hard stories. But also about big hearts.','10 Chancery Lane Gallery, 10 Chancery Ln, Central');
INSERT INTO _elnCopy VALUES('elnBook00011','zh-hant','二十六歲的自由設計師亞當在少年時確診妥瑞症。他首次參加互助小組，認識了臉上有血管瘤的安娜、脫髮的瑪爾塔和患白蝕的伊娃，翌週便搬去與她們同住。作者借自身經歷，描寫亞當如何從隱藏自己，到在家庭、工作和感情中讓人看見自己，學習接納與自愛。','二十六歲的自由設計師亞當在少年時確診妥瑞症。第一次參加互助小組聚會，他認識了臉上有血管瘤的慈善工作者安娜、患有脫髮症的電視主播瑪爾塔，以及患有白蝕的化妝師伊娃。翌週，他便搬去與她們同住。作者以自己與妥瑞症共處的經驗，寫亞當如何不再躲藏，嘗試在家庭、工作和私人生活中讓人看見真正的自己。

《(IN)Visible》探問與眾不同意味着甚麼，鼓勵人們接納與包容。它寫恐懼與逃避，寫人多麼需要愛與認同，寫我們如何不斷與自卑搏鬥，試着開始愛自己。書裏有許多艱難的故事，也有許多寬厚的心。',NULL,'中環贊善里10號','(IN)Visible');
INSERT INTO _elnCopy VALUES('elnBook00011','zh-hans','二十六岁的自由设计师亚当在少年时确诊妥瑞症。他首次参加互助小组，认识了脸上有血管瘤的安娜、脱发的玛尔塔和患白蚀的伊娃，翌周便搬去与她们同住。作者借自身经历，描写亚当如何从隐藏自己，到在家庭、工作和感情中让人看见自己，学习接纳与自爱。','二十六岁的自由设计师亚当在少年时确诊图雷特综合征。第一次参加互助小组聚会，他认识了脸上有血管瘤的慈善工作者安娜、患有脱发症的电视主播玛尔塔，以及患有白癜风的化妆师伊娃。翌周，他便搬去与她们同住。作者以自己与图雷特综合征共处的经验，写亚当如何不再躲藏，尝试在家庭、工作和私人生活中让人看见真正的自己。

《(IN)Visible》探问与众不同意味着什么，鼓励人们接纳与包容。它写恐惧与逃避，写人多么需要爱与认同，写我们如何不断与自卑搏斗，试着开始爱自己。书里有许多艰难的故事，也有许多宽厚的心。',NULL,'中环赞善里10号','(IN)Visible');
INSERT INTO _elnAdd VALUES('eln2025Book001','eln_awards',NULL,NULL);
INSERT INTO _elnList VALUES('eln2025Book001','en',NULL,'German Book Prize 2021 (longlist)');
INSERT INTO _elnList VALUES('eln2025Book001','zh-hant',NULL,'2021年德國圖書獎（入選初選名單）');
INSERT INTO _elnList VALUES('eln2025Book001','zh-hans',NULL,'2021年德国图书奖（入选初选名单）');
INSERT INTO _elnAdd VALUES('eln2025Book002','eln_awards',NULL,NULL);
INSERT INTO _elnList VALUES('eln2025Book002','en',NULL,'Magnesia Litera (winner)');
INSERT INTO _elnList VALUES('eln2025Book002','zh-hant',NULL,'馬格內西亞文學獎（獲獎）');
INSERT INTO _elnList VALUES('eln2025Book002','zh-hans',NULL,'马格内西亚文学奖（获奖）');
INSERT INTO _elnAdd VALUES('elnBook00001','eln_awards',NULL,NULL);
INSERT INTO _elnList VALUES('elnBook00001','en',NULL,'IndieReader Discovery Award 2022 — Short Stories (winner)');
INSERT INTO _elnList VALUES('elnBook00001','zh-hant',NULL,'2022年 IndieReader 發掘獎短篇小說類（獲獎）');
INSERT INTO _elnList VALUES('elnBook00001','zh-hans',NULL,'2022年 IndieReader 发掘奖短篇小说类（获奖）');
INSERT INTO _elnAdd VALUES('elnBook00006','eln_awards',NULL,NULL);
INSERT INTO _elnList VALUES('elnBook00006','en',NULL,'Prix Françoise Sagan (winner)
Prix Marie Claire (winner)
International Booker Prize 2022 (longlist)
New York Times Notable Book
Library Journal Best Book of 2021');
INSERT INTO _elnList VALUES('elnBook00006','zh-hant',NULL,'法蘭索瓦絲・莎岡獎（獲獎）
《美麗佳人》文學獎（獲獎）
2022年國際布克獎（入選初選名單）
《紐約時報》值得關注的圖書
《圖書館期刊》2021年最佳圖書');
INSERT INTO _elnList VALUES('elnBook00006','zh-hans',NULL,'法兰索瓦丝·莎冈奖（获奖）
《美丽佳人》文学奖（获奖）
2022年国际布克奖（入选初选名单）
《纽约时报》值得关注的图书
《图书馆期刊》2021年最佳图书');
INSERT INTO _elnAdd VALUES('elnBook00007','eln_awards',NULL,NULL);
INSERT INTO _elnList VALUES('elnBook00007','en',NULL,'Best Translated Book Award 2013 — Fiction (winner, translated by George Szirtes)
Author: Nobel Prize in Literature 2025');
INSERT INTO _elnList VALUES('elnBook00007','zh-hant',NULL,'2013年最佳翻譯圖書獎小說類（獲獎，喬治・西爾泰什譯）
作者榮獲2025年諾貝爾文學獎');
INSERT INTO _elnList VALUES('elnBook00007','zh-hans',NULL,'2013年最佳翻译图书奖小说类（获奖，乔治·西尔泰什译）
作者荣获2025年诺贝尔文学奖');
INSERT INTO _elnAdd VALUES('elnBook00008','eln_awards',NULL,NULL);
INSERT INTO _elnList VALUES('elnBook00008','en',NULL,'Premio Campiello 2021 (winner)
Premio Strega 2021 (finalist)');
INSERT INTO _elnList VALUES('elnBook00008','zh-hant',NULL,'2021年坎皮耶洛文學獎（獲獎）
2021年斯特雷加文學獎（入圍決選）');
INSERT INTO _elnList VALUES('elnBook00008','zh-hans',NULL,'2021年坎皮耶洛文学奖（获奖）
2021年斯特雷加文学奖（入围决选）');
INSERT INTO _elnAdd VALUES('eln2027Slot08','eln_awards',NULL,NULL);
INSERT INTO _elnList VALUES('eln2027Slot08','en',NULL,'Premio Cálamo Extraordinario (winner)
Premio Andalucía de la Crítica (winner)');
INSERT INTO _elnList VALUES('eln2027Slot08','zh-hant',NULL,'卡拉莫特別獎（獲獎）
安達盧西亞評論家獎（獲獎）');
INSERT INTO _elnList VALUES('eln2027Slot08','zh-hans',NULL,'卡拉莫特别奖（获奖）
安达卢西亚评论家奖（获奖）');
INSERT INTO _elnList VALUES('eln2027Slot02','en','2024 Prix Renaudot and international Choix Goncourt awards.','Prix Renaudot 2024 (winner)
Choix Goncourt in 28 countries (winner)');
INSERT INTO _elnList VALUES('eln2027Slot02','zh-hant','2024年雷諾多文學獎及多個國際龔古爾選擇獎','2024年勒諾多文學獎（獲獎）
28個國家的龔古爾選擇獎（獲獎）');
INSERT INTO _elnList VALUES('eln2027Slot02','zh-hans','2024年雷诺多文学奖及多个国际龚古尔选择奖','2024年勒诺多文学奖（获奖）
28个国家的龚古尔选择奖（获奖）');
INSERT INTO _elnList VALUES('eln2027Slot09','en','2014, Winner of the BBC Ukraine Book of the Year Award
2015, Winner of the Joseph Conrad Korzeniowski Literary Prize
2015, Winner of the Lesia and Petro Kovaliv Award
2017, Winner of the Visegrad Eastern Partnership Literary Award','BBC Ukraine Book of the Year 2014 (winner)
Author: Joseph Conrad Korzeniowski Literary Prize 2015
Lesia and Petro Kovaliv Award 2015 (winner)
Author: Visegrad Eastern Partnership Literary Award');
INSERT INTO _elnList VALUES('eln2027Slot09','zh-hant','2014年 BBC 烏克蘭年度圖書獎
2015年 Joseph Conrad Korzeniowski 文學獎
2015年 Lesia 與 Petro Kovaliv 獎
2017年維謝格拉德東部夥伴關係文學獎','2014年 BBC 烏克蘭年度圖書獎（獲獎）
作者榮獲2015年約瑟夫・康拉德文學獎
2015年萊西婭與彼得羅・科瓦利夫獎（獲獎）
作者榮獲維謝格拉德東部夥伴關係文學獎');
INSERT INTO _elnList VALUES('eln2027Slot09','zh-hans','2014年 BBC 乌克兰年度图书奖
2015年 Joseph Conrad Korzeniowski 文学奖
2015年 Lesia 与 Petro Kovaliv 奖
2017年维谢格拉德东部伙伴关系文学奖','2014年 BBC 乌克兰年度图书奖（获奖）
作者荣获2015年约瑟夫·康拉德文学奖
2015年莱西娅与彼得罗·科瓦利夫奖（获奖）
作者荣获维谢格拉德东部伙伴关系文学奖');
INSERT INTO _elnAdd VALUES('elnBook00003','eln_translator','Alta L. Price',NULL);
INSERT INTO _elnAdd VALUES('elnBook00006','eln_translator','Leslie Camhi',NULL);
INSERT INTO _elnAdd VALUES('elnBook00008','eln_translator','Hope Campbell Gustafson',NULL);
INSERT INTO _elnAdd VALUES('elnBook00011','eln_translator','Hanna Leliv and Isaac Stackhouse Wheeler',NULL);
INSERT INTO _elnAdd VALUES('elnBook00006','eln_publisher','Simon & Schuster',NULL);
INSERT INTO _elnAdd VALUES('elnBook00006','eln_isbn','9781982108793',NULL);
INSERT INTO _elnAdd VALUES('elnBook00011','eln2024HostProp',NULL,'eln-eln2024HostProp-5');
INSERT INTO _elnAdd VALUES('eln2024Spot004','eln_awards',NULL,NULL);
INSERT INTO _elnList VALUES('eln2024Spot004','en',NULL,'Prix Médicis 2022 — French fiction (second selection)');
INSERT INTO _elnList VALUES('eln2024Spot004','zh-hant',NULL,'2022年梅迪奇獎法語小說類（入選第二輪）');
INSERT INTO _elnList VALUES('eln2024Spot004','zh-hans',NULL,'2022年梅迪奇奖法语小说类（入选第二轮）');
INSERT INTO _elnAdd VALUES('elnBook00003','eln_awards',NULL,NULL);
INSERT INTO _elnList VALUES('elnBook00003','en',NULL,'Bavarian Book Prize 2021 — Bayern 2 Audience Award (winner)
World Literature Today Notable Translations of 2023');
INSERT INTO _elnList VALUES('elnBook00003','zh-hant',NULL,'2021年巴伐利亞圖書獎 Bayern 2 讀者票選獎（獲獎）
入選《今日世界文學》2023年矚目翻譯作品');
INSERT INTO _elnList VALUES('elnBook00003','zh-hans',NULL,'2021年巴伐利亚图书奖 Bayern 2 读者票选奖（获奖）
入选《今日世界文学》2023年瞩目翻译作品');
INSERT INTO _elnList VALUES('eln2027Slot07','en','2026 Edgar Allan Poe Awards: Nominee for Best Paperback Original.
2026 Dublin Literary Award: Longlisted.
2024 Libris Literature Prize: Shortlisted (for the original Dutch edition, Luister).
2024 NS Publiekprijs: Nominated (for Luister).
Best-of Lists: Named a Publishers Weekly Best Book of 2025 / Best Mystery/Thriller selection, and recognized among the top books of 2023 in the Netherlands by outlets including Het Parool, de Volkskrant, Trouw, and NRC','Edgar Allan Poe Awards 2026 — Best Paperback Original (nominee)
Dublin Literary Award 2026 (longlist)
Libris Literature Prize 2024 (shortlist, Luister)
NS Publieksprijs 2024 (nominee, Luister)
Publishers Weekly Best Books 2025 — Mystery/Thriller
Dutch best books of 2023 — selections by Het Parool, de Volkskrant, Trouw and NRC, among others');
INSERT INTO _elnList VALUES('eln2027Slot07','zh-hant','獲2026年愛倫坡獎最佳平裝原創小說提名
入選2026年都柏林文學獎初選名單
荷蘭文原版 Luister 入圍2024年 Libris 文學獎決選
Luister 獲2024年 NS 讀者獎提名
入選《出版人週刊》2025年最佳圖書及最佳推理／驚悚小說，並獲 Het Parool、de Volkskrant、Trouw 和 NRC 等荷蘭媒體選為2023年最佳圖書之一','2026年愛倫坡獎最佳平裝原創小說（獲提名）
2026年都柏林文學獎（入選初選名單）
2024年利布里斯文學獎（荷蘭文原著《Luister》入圍決選）
2024年 NS 讀者獎（《Luister》獲提名）
《出版人週刊》2025年最佳圖書（推理及驚悚小說類）
獲 Het Parool、de Volkskrant、Trouw 和 NRC 等荷蘭媒體選為2023年最佳圖書之一');
INSERT INTO _elnList VALUES('eln2027Slot07','zh-hans','获2026年爱伦坡奖最佳平装原创小说提名
入选2026年都柏林文学奖初选名单
荷兰文原版 Luister 入围2024年 Libris 文学奖决选
Luister 获2024年 NS 读者奖提名
入选《出版人周刊》2025年最佳图书及最佳推理／惊悚小说，并获 Het Parool、de Volkskrant、Trouw 和 NRC 等荷兰媒体选为2023年最佳图书之一','2026年爱伦坡奖最佳平装原创小说（获提名）
2026年都柏林文学奖（入选初选名单）
2024年利布里斯文学奖（荷兰文原著《Luister》入围决选）
2024年 NS 读者奖（《Luister》获提名）
《出版人周刊》2025年最佳图书（推理及惊悚小说类）
获 Het Parool、de Volkskrant、Trouw 和 NRC 等荷兰媒体选为2023年最佳图书之一');

-- Resolve the active catalogue and approved naming rule on the target installation.
CREATE TABLE _elnRun(token TEXT PRIMARY KEY,project TEXT,actor TEXT);
INSERT INTO _elnRun
 SELECT 'eln-book-locales-v1',p.id,c.actorId FROM project p
 JOIN revisionChangeSet c ON c.id='eln-book-titles-v4'
 WHERE p.id='vGBvWfSZNELM' AND p.code='eln' AND NOT p.isArchived
 AND NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-book-locales-v1');
DELETE FROM _elnBooks WHERE NOT EXISTS(
 SELECT 1 FROM feature f JOIN _elnRun ON project=f.projectId
 JOIN featureRevision r ON r.id=f.currentRevisionId AND r.featureId=f.id
 JOIN featureProperty b ON b.featureId=f.id AND b.propertyId='eln_bookTitle'
 JOIN featureDisplayTemplateOutput g ON g.featureId=f.id AND g.locale='en'
 WHERE f.id=fid AND f.layerId=layer AND NOT f.isDraft AND NOT f.isArchived AND NOT f.isPendingReview
 AND json_extract(f.nameTemplate,'$.rule.registry.id')='eln-2027-books-v1'
 AND g.templateId='eln-2027-books-v1' AND g.templateVersion=4
 AND json_extract(f.nameTemplate,'$.rule.registry.version')=4
 AND b.value=book AND json_extract(r.content,'$.properties.eln_bookTitle.selection.value')=book
 AND (SELECT value FROM featureProperty WHERE featureId=f.id AND propertyId='eln_isbn') IS isbn);
CREATE TABLE _elnDefinition(pid TEXT PRIMARY KEY,entry TEXT);
INSERT INTO _elnDefinition SELECT j.key,j.value FROM _elnRun JOIN propertyCatalogRevisionHead h ON h.resourceId=project AND h.scope='project' JOIN propertyCatalogRevision r ON r.id=h.currentRevisionId,json_each(r.content) j;

-- Never restore a selection deliberately removed by an editor.
DELETE FROM _elnAdd WHERE fid NOT IN(SELECT fid FROM _elnBooks)
 OR pid NOT IN(SELECT pid FROM _elnDefinition)
 OR EXISTS(SELECT 1 FROM featureProperty WHERE featureId=fid AND propertyId=pid)
 OR EXISTS(SELECT 1 FROM featureRevision WHERE featureId=fid AND json_type(content,'$.properties.'||pid)='object')
 OR (fid='elnBook00006' AND pid<>'eln_awards' AND EXISTS(
 SELECT 1 FROM featureProperty WHERE featureId=fid AND propertyId IN('eln_translator','eln_publisher','eln_isbn')))
 OR (opt IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM propertyValue v JOIN featureProperty p ON p.featureId=fid AND p.propertyId='j608565AMXfN'
 WHERE v.id=opt AND v.propertyId=pid AND v.value='The Ukrainian Society of Hong Kong' AND p.propertyValueId='Am5$Z1oqwaa7'));

-- Treat all three versions of a list as one unit, preserving item order.
CREATE TABLE _elnKeepList(fid TEXT PRIMARY KEY);
INSERT INTO _elnKeepList
 SELECT DISTINCT l.fid FROM _elnList l WHERE l.prior IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM featurePropertyI18n t WHERE t.featureId=l.fid AND t.locale=l.lang AND t.propertyId='eln_awards' AND t.value=l.prior);
DELETE FROM _elnList WHERE fid NOT IN(SELECT fid FROM _elnBooks)
 OR (prior IS NULL AND fid NOT IN(SELECT fid FROM _elnAdd WHERE pid='eln_awards'))
 OR fid IN(SELECT fid FROM _elnKeepList);
DROP TABLE _elnKeepList;

-- Use full copy only for the known English source. Keep authored descriptions,
-- addresses, name overrides, provenance and locale deletions intact.
DELETE FROM _elnCopy WHERE fid NOT IN(SELECT fid FROM _elnBooks)
 OR NOT EXISTS(SELECT 1 FROM _elnBooks b JOIN featurePropertyI18n t ON t.featureId=b.fid
 WHERE b.fid=_elnCopy.fid AND t.propertyId='ZkXV20T2Bsa7' AND t.locale='en' AND t.value=b.source);
CREATE TABLE _elnNew(fid TEXT,lang TEXT,base TEXT,body TEXT,street TEXT,PRIMARY KEY(fid,lang));
INSERT INTO _elnNew
 SELECT c.fid,c.lang,c.base,coalesce(c.body,c.syn),CASE WHEN i.displayAddress IS b.addr OR
 (c.fid='elnBook00011' AND i.displayAddress='10 Chancery Lane, Central') THEN c.street END
 FROM _elnCopy c JOIN _elnBooks b USING(fid) JOIN featureI18n i ON i.featureId=c.fid AND i.locale='en'
 WHERE i.description IS b.descr AND NOT EXISTS(
 SELECT 1 FROM featureDisplayTemplateOutput WHERE featureId=c.fid AND locale=c.lang)
 AND NOT EXISTS(SELECT 1 FROM featureI18n WHERE featureId=c.fid AND locale=c.lang)
 AND NOT EXISTS(SELECT 1 FROM featureRevision WHERE featureId=c.fid AND json_type(content,'$.translations."'||c.lang||'"')='object');
UPDATE _elnCopy SET syn=NULL WHERE NOT EXISTS(
 SELECT 1 FROM featurePropertyI18n t WHERE t.featureId=fid AND t.propertyId='ZkXV20T2Bsa7' AND t.locale=lang AND t.value=prior);
CREATE TABLE _elnChanged(fid TEXT,pid TEXT,PRIMARY KEY(fid,pid));
INSERT INTO _elnChanged SELECT fid,pid FROM _elnAdd
 UNION SELECT fid,'eln_awards' FROM _elnList
 UNION SELECT fid,'ZkXV20T2Bsa7' FROM _elnCopy WHERE syn IS NOT NULL;
-- 0301 assigned English globally. The organiser supplied the French Grasset edition.
INSERT INTO _elnChanged
 SELECT fid,'eln_language' FROM _elnBooks b
 WHERE fid='eln2027Slot02' AND isbn='9782246831457'
 AND EXISTS(SELECT 1 FROM featureProperty WHERE featureId=b.fid AND propertyId='eln_publisher' AND value='Grasset')
 AND 3=(SELECT count(*) FROM featurePropertyI18n WHERE featureId=b.fid AND propertyId='eln_language'
 AND locale IN('en','zh-hant','zh-hans') AND value=CASE locale WHEN 'en' THEN 'English' ELSE '英文' END);

CREATE TABLE _elnEnglish(fid TEXT PRIMARY KEY,body TEXT);
INSERT INTO _elnEnglish SELECT b.fid,b.source FROM _elnBooks b JOIN featureI18n i ON i.featureId=b.fid AND i.locale='en'
 WHERE b.descr IS NULL AND i.description IS NULL AND EXISTS(SELECT 1 FROM _elnCopy c WHERE c.fid=b.fid)
 AND i.translationProvenance IS NULL AND NOT EXISTS(SELECT 1 FROM featureRevision WHERE featureId=b.fid AND json_extract(content,'$.translations.en.description.value') IS NOT NULL);

INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT token,actor,'migration','ELN book descriptions, translations and edition evidence',datetime('now') FROM _elnRun
 WHERE EXISTS(SELECT 1 FROM _elnChanged UNION ALL SELECT 1 FROM _elnNew UNION ALL SELECT 1 FROM _elnEnglish);
INSERT INTO featureRevisionWriteScope SELECT fid,token FROM _elnRun CROSS JOIN
 (SELECT fid FROM _elnChanged UNION SELECT fid FROM _elnNew UNION SELECT fid FROM _elnEnglish);

INSERT INTO featureProperty(featureId,propertyId,value,propertyValueId) SELECT fid,pid,val,opt FROM _elnAdd;
INSERT INTO featurePropertyI18n(featureId,propertyId,locale,value,valueGen)
 SELECT fid,'eln_awards',lang,items,0 FROM _elnList WHERE prior IS NULL;
UPDATE featurePropertyI18n SET value=items,valueGen=0 FROM _elnList
 WHERE featureId=fid AND locale=lang AND propertyId='eln_awards' AND value=prior;
UPDATE featurePropertyI18n SET value=syn,valueGen=0 FROM _elnCopy
 WHERE featureId=fid AND locale=lang AND propertyId='ZkXV20T2Bsa7' AND syn IS NOT NULL AND value=prior;
UPDATE featurePropertyI18n SET value=CASE locale WHEN 'en' THEN 'French' ELSE '法文' END
 WHERE featureId IN(SELECT fid FROM _elnChanged WHERE pid='eln_language')
 AND propertyId='eln_language' AND locale IN('en','zh-hant','zh-hans');
UPDATE featureI18n SET description=body,descriptionGen=0 FROM _elnEnglish WHERE featureId=fid AND locale='en';
INSERT INTO featureI18n(featureId,locale,title,baseName,titleGen,description,descriptionGen,displayAddress,displayAddressGen,addressProperties)
 SELECT fid,lang,base,base,0,body,0,street,0,'{}' FROM _elnNew;
INSERT INTO featureDisplayTemplateOutput(featureId,locale,templateId,templateVersion,title)
 SELECT fid,lang,'eln-2027-books-v1',4,book FROM _elnNew JOIN _elnBooks USING(fid);

-- Merge only new locale records and the previously absent English description.
CREATE TABLE _elnLocales(fid TEXT,lang TEXT,entry TEXT,PRIMARY KEY(fid,lang));
INSERT INTO _elnLocales
 SELECT f.id,j.key,CASE WHEN j.key='en' AND e.body IS NOT NULL THEN
 json_set(j.value,'$.description',json_object('value',e.body,'generated',json('false'))) ELSE j.value END
 FROM feature f JOIN featureRevision r ON r.id=f.currentRevisionId
 JOIN featureRevisionWriteScope w ON w.featureId=f.id JOIN _elnRun u ON w.token=u.token
 LEFT JOIN _elnEnglish e ON e.fid=f.id,json_each(r.content,'$.translations') j;
INSERT INTO _elnLocales SELECT fid,lang,json_object('nameOverride',NULL,
 'title',json_object('value',base,'generated',json('false')),
 'description',json_object('value',body,'generated',json('false')),
 'address',json_object('value',street,'generated',json('false'),'properties',json('{}'))) FROM _elnNew;
CREATE TABLE _elnFields(fid TEXT,pid TEXT,entry TEXT,PRIMARY KEY(fid,pid));
INSERT INTO _elnFields
 SELECT f.id,j.key,j.value FROM feature f JOIN featureRevision r ON r.id=f.currentRevisionId,json_each(r.content,'$.properties') j
 WHERE f.id IN(SELECT featureId FROM featureRevisionWriteScope WHERE token IN(SELECT token FROM _elnRun))
 AND NOT EXISTS(SELECT 1 FROM _elnChanged WHERE fid=f.id AND pid=j.key);
INSERT INTO _elnFields
 SELECT fp.featureId,pid,json_object('selection',json_object('value',fp.value,'valueJson',fp.valueJson,'propertyValueId',fp.propertyValueId,
 'definition',json_set(json_remove(json_extract(d.entry,'$.record'),'$.projectId','$.organisationId','$.hubId','$.scope','$.isUserContributable','$.isDefaultEnabled'),
 '$.labels',(SELECT json_group_object(locale,json_object('value',label,'generated',json(CASE labelGen WHEN 1 THEN 'true' ELSE 'false' END))) FROM propertyI18n WHERE propertyId=pid),
 '$.selectedOption',json((SELECT json_object('id',v.id,'value',v.value,'translations',(SELECT json_group_object(locale,json_object('value',t.value,'generated',json(CASE valueGen WHEN 1 THEN 'true' ELSE 'false' END)))
 FROM propertyValueI18n t WHERE t.propertyValueId=v.id)) FROM propertyValue v WHERE v.id=fp.propertyValueId)))),
 'translations',(SELECT json_group_object(locale,json_object('value',t.value,'generated',json(CASE valueGen WHEN 1 THEN 'true' ELSE 'false' END))) FROM featurePropertyI18n t WHERE t.featureId=fp.featureId AND t.propertyId=pid))
 FROM featureProperty fp JOIN _elnDefinition d ON d.pid=fp.propertyId WHERE EXISTS(SELECT 1 FROM _elnChanged c WHERE c.fid=fp.featureId AND c.pid=fp.propertyId);
INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence)
 SELECT token||'-'||f.id,f.id,r.id,token,json_set(r.content,'$.properties',(SELECT json_group_object(pid,json(entry)) FROM _elnFields WHERE fid=f.id),
 '$.translations',(SELECT json_group_object(lang,json(entry)) FROM _elnLocales WHERE fid=f.id)),r.recordState,f.revisionVersion+1 FROM feature f JOIN featureRevision r ON r.id=f.currentRevisionId
 JOIN featureRevisionWriteScope w ON w.featureId=f.id WHERE w.token IN(SELECT token FROM _elnRun);
UPDATE feature SET currentRevisionId=token||'-'||id,revisionVersion=revisionVersion+1 FROM featureRevisionWriteScope w WHERE w.featureId=feature.id AND w.token IN(SELECT token FROM _elnRun);
DELETE FROM featureRevisionWriteScope WHERE token IN(SELECT token FROM _elnRun);
DROP TABLE _elnChanged;
DROP TABLE _elnDefinition;
DROP TABLE _elnFields;
DROP TABLE _elnRun;
DROP TABLE _elnLocales;
DROP TABLE _elnNew;
DROP TABLE _elnEnglish;
DROP TABLE _elnBooks;
DROP TABLE _elnCopy;
DROP TABLE _elnAdd;
DROP TABLE _elnList;
