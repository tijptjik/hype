-- Refs #195. Replay after the ELN source import and 0296, 0299 and 0300.
-- All changes run in one D1 migration transaction. Never import private source files into SQL.
CREATE TABLE _elnBook(id TEXT PRIMARY KEY,layerId TEXT,n INTEGER,hant TEXT,hans TEXT);
CREATE TABLE _elnPrize(id TEXT PRIMARY KEY,original TEXT,en TEXT,hant TEXT,hans TEXT);
CREATE TABLE _elnLabel(en TEXT PRIMARY KEY,hant TEXT,hans TEXT);
INSERT INTO _elnBook VALUES
('eln2024Spot001','lvWu_dCwiVZt',207,'1980年代末的東柏林，十九歲的卡塔琳娜愛上了五十多歲的已婚作家漢斯。兩人的關係漸漸走向自毀，東德也同時走向瓦解。','1980年代末的东柏林，十九岁的卡塔琳娜爱上了五十多岁的已婚作家汉斯。两人的关系渐渐走向自毁，东德也同时走向瓦解。'),
('eln2024Spot002','lvWu_dCwiVZt',188,'納米在受污染、日漸萎縮的湖邊長大。他離開漁村尋找失蹤的母親，在滿目瘡痍的世界裏，唯有勇氣和毅力才能讓他活下去。','纳米在受污染、日渐萎缩的湖边长大。他离开渔村寻找失踪的母亲，在满目疮痍的世界里，唯有勇气和毅力才能让他活下去。'),
('eln2024Spot003','lvWu_dCwiVZt',191,'年輕的石貂阿奇在一個動物會說話的世界裏掙扎求存。學會讀寫後，他開始思索上帝、死亡，以及擁有人類意識意味着甚麼。','年轻的石貂阿奇在一个动物会说话的世界里挣扎求存。学会读写后，他开始思索上帝、死亡，以及拥有人类意识意味着甚么。'),
('eln2024Spot004','lvWu_dCwiVZt',228,'一則冒犯人的社交媒體帖文，意外促成小說家奧斯卡與女演員麗貝卡的通信。兩人談及成癮、衰老、名氣及性失當，漸漸建立友誼。','一则冒犯人的社交媒体帖文，意外促成小说家奥斯卡与女演员丽贝卡的通信。两人谈及成瘾、衰老、名气及性失当，渐渐建立友谊。'),
('eln2025Book001','0bf1RYWdpaAt',232,'蘇聯解體後，莉娜和塔季揚娜在動盪中生活。她們在移民、愛情及生存上的抉擇影響女兒的一生，將兩代人的經歷連在一起。','苏联解体后，莉娜和塔季扬娜在动荡中生活。她们在移民、爱情及生存上的抉择影响女儿的一生，将两代人的经历连在一起。'),
('eln2025Book002','0bf1RYWdpaAt',251,'1945年布爾諾解放後，儘管母親是捷克人，格爾塔仍與其他德裔居民一同被驅逐。她抱着襁褓中的女兒，開始了長達數十年的流離生活。','1945年布尔诺解放后，尽管母亲是捷克人，格尔塔仍与其他德裔居民一同被驱逐。她抱着襁褓中的女儿，开始了长达数十年的流离生活。'),
('eln2025Book003','0bf1RYWdpaAt',225,'西諾以童年遭受性侵的經歷為起點，結合親身見證與文學反思，探討暴力、記憶和敘事的界限，以及書寫如何面對創傷。','西诺以童年遭受性侵的经历为起点，结合亲身见证与文学反思，探讨暴力、记忆和叙事的界限，以及书写如何面对创伤。'),
('eln2025Book004','0bf1RYWdpaAt',234,'安娜和湯姆在柏林從事創意工作，生活令人稱羨。然而，在公寓、照片和悉心經營的形象背後，兩人的不滿揭露了網上理想生活與現實的距離。','安娜和汤姆在柏林从事创意工作，生活令人称羡。然而，在公寓、照片和悉心经营的形象背后，两人的不满揭露了网上理想生活与现实的距离。'),
('eln2025Book005','0bf1RYWdpaAt',240,'母親去世、父親出獄後，安德拉什搬到布達佩斯，開始接觸攝影。他回憶家庭、藝術抱負和一段令人無法自拔的戀情。','母亲去世、父亲出狱后，安德拉什搬到布达佩斯，开始接触摄影。他回忆家庭、艺术抱负和一段令人无法自拔的恋情。'),
('eln2025Book006','0bf1RYWdpaAt',195,'每年夏天，埃莉娜都要回到拉普蘭，在三天內釣到一條指定的狗魚，否則便會遭受致命詛咒。今年，超自然生物與一名調查命案的警探讓任務變得更複雜。','每年夏天，埃莉娜都要回到拉普兰，在三天内钓到一条指定的狗鱼，否则便会遭受致命诅咒。今年，超自然生物与一名调查命案的警探让任务变得更复杂。'),
('eln2025Book007','0bf1RYWdpaAt',205,'十五篇故事描繪都柏林普通人從童年、青春期到成年的生活。失望與頓悟的瞬間，揭示了理想與日常生活的距離。','十五篇故事描绘都柏林普通人从童年、青春期到成年的生活。失望与顿悟的瞬间，揭示了理想与日常生活的距离。'),
('eln2025Book008','0bf1RYWdpaAt',221,'這本故事集重現「遺忘書之墓」系列小說的神秘氛圍，將奇人、隱秘往事與哥德式想像交織在一起。','这本故事集重现「遗忘书之墓」系列小说的神秘氛围，将奇人、隐秘往事与哥德式想像交织在一起。'),
('eln2025Book009','0bf1RYWdpaAt',217,'諾彤以父親的口吻想像他的一生，追溯塑造他的經歷與選擇。小說探討家庭、和解，以及一場致命危機背後的個人歷史。','诺彤以父亲的口吻想像他的一生，追溯塑造他的经历与选择。小说探讨家庭、和解，以及一场致命危机背后的个人历史。'),
('eln2025Book010','0bf1RYWdpaAt',203,'某個無名國度的人突然不再死亡。歡慶隨即讓位給現實和道德上的混亂。死神終於復工，改為預先寄信通知，直到一封信意外退回。','某个无名国度的人突然不再死亡。欢庆随即让位给现实和道德上的混乱。死神终于复工，改为预先寄信通知，直到一封信意外退回。'),
('eln2025Book011','0bf1RYWdpaAt',222,'阿拉斯加·桑德斯遇害案看似告破十一年後，作家馬庫斯與警長佩里重新調查。新證據動搖了原來的判決，再次揭開錯綜複雜的案情。','阿拉斯加·桑德斯遇害案看似告破十一年后，作家马库斯与警长佩里重新调查。新证据动摇了原来的判决，再次揭开错综复杂的案情。'),
('eln2025Book012','0bf1RYWdpaAt',237,'一群男子修復偏僻村落附近的廢棄工廠，製造聲稱能帶來幸福的機器。這場實驗以諷刺筆觸反思社群與日常生活。','一群男子修复偏僻村落附近的废弃工厂，制造声称能带来幸福的机器。这场实验以讽刺笔触反思社群与日常生活。'),
('eln2025Book013','0bf1RYWdpaAt',124,'這些寫於1957至1997年的詩作，以機智、精準和哲思探索日常生活、歷史與人的存在。','这些写于1957至1997年的诗作，以机智、精准和哲思探索日常生活、历史与人的存在。'),
('eln2027BookCZ','zJJawV9ay56p',729,'2013年獲 Magnesia Litera 年度散文作品獎的《Ceilings》是一部多聲部小說。敘事者在布拉格一所精神病院接受戒癮治療，內心與外界、現實與夢境的界線逐漸模糊。牆壁與天花板破開，兄妹的性別與身分流轉交疊。作者藉此描繪走出自我、與他人相遇的艱難。','2013年获 Magnesia Litera 年度散文作品奖的《Ceilings》是一部多声部小说。叙事者在布拉格一所精神病院接受戒瘾治疗，内心与外界、现实与梦境的界线逐渐模糊。墙壁与天花板破开，兄妹的性别与身分流转交叠。作者借此描绘走出自我、与他人相遇的艰难。'),
('eln2027BookDE','zJJawV9ay56p',1125,'舞者兼行為藝術家朱諾白天照顧病重的丈夫，晚上與網上愛情騙子聊天。明知風險，她仍享受暢所欲言的自由。她與遠在千里之外的貝努一拍即合。小說探討衰老與青春、網絡時代的真誠，以及愛與慾望的矛盾。處境迥異的人仰望的仍是同一片星空。','舞者兼行为艺术家朱诺白天照顾病重的丈夫，晚上与网上爱情骗子聊天。明知风险，她仍享受畅所欲言的自由。她与远在千里之外的贝努一拍即合。小说探讨衰老与青春、网络时代的真诚，以及爱与欲望的矛盾。处境迥异的人仰望的仍是同一片星空。'),
('eln2027Slot02','zJJawV9ay56p',334,'米蘭在巴黎附近長大，父親是法國人，來自盧旺達的母親從不談起往事。1994年，一名年幼的盧旺達親戚到訪法國後突然被送回。此後數十年間，米蘭多次前往盧旺達，揭開家族秘密，以及1994年針對圖西族的種族滅絕如何影響一代又一代人。','米兰在巴黎附近长大，父亲是法国人，来自卢旺达的母亲从不谈起往事。1994年，一名年幼的卢旺达亲戚到访法国后突然被送回。此后数十年间，米兰多次前往卢旺达，揭开家族秘密，以及1994年针对图西族的种族灭绝如何影响一代又一代人。'),
('eln2027Slot04','zJJawV9ay56p',1153,'溫和的大個子弗洛里安上過成人物理課後，深信災難迫在眉睫，於是不斷寫信給德國總理默克爾，警告一切物質即將毀滅。他在德國東部小鎮替新納粹團夥頭目清除塗鴉，被迫加入追捕行動，真狼的出現更令局面失控。小說以一個連綿不斷的長句，諷刺人們面對道德與環境困境時的無力感。','温和的大个子弗洛里安上过成人物理课后，深信灾难迫在眉睫，于是不断写信给德国总理默克尔，警告一切物质即将毁灭。他在德国东部小镇替新纳粹团伙头目清除涂鸦，被迫加入追捕行动，真狼的出现更令局面失控。小说以一个连绵不断的长句，讽刺人们面对道德与环境困境时的无力感。'),
('eln2027Slot05','zJJawV9ay56p',1379,'1934年6月，卡洛帶着來自意大利北部的妻子安娜，回到南部家鄉利扎內洛。村裏人人相識，安娜卻與眾不同。她不愛閒談，不上教堂，喜愛讀書。送信的工作讓她走進村民的生活，為秘密相愛的人傳情，為等待戰地消息的家庭送信，也幫助不識字的人。有些聯繫卻來得太遲。','1934年6月，卡洛带着来自意大利北部的妻子安娜，回到南部家乡利扎内洛。村里人人相识，安娜却与众不同。她不爱闲谈，不上教堂，喜爱读书。送信的工作让她走进村民的生活，为秘密相爱的人传情，为等待战地消息的家庭送信，也帮助不识字的人。有些联系却来得太迟。'),
('eln2027Slot06','zJJawV9ay56p',1424,'故事橫跨愛爾蘭大饑荒前後。1865年，托馬斯和不情願的兒子利亞姆在大西洋畔風勢強勁的半島參與全國測繪。饑荒摧毀了無數家園，托馬斯決心讓地圖留下記錄。離散與重逢、殖民與反抗、埋藏的寶物、古老樹林與不散的幽靈，交織成一個關於土地、歷史與生存的故事。','故事横跨爱尔兰大饥荒前后。1865年，托马斯和不情愿的儿子利亚姆在大西洋畔风势强劲的半岛参与全国测绘。饥荒摧毁了无数家园，托马斯决心让地图留下记录。离散与重逢、殖民与反抗、埋藏的宝物、古老树林与不散的幽灵，交织成一个关于土地、历史与生存的故事。'),
('eln2027Slot07','zJJawV9ay56p',774,'這部以巴黎和荷蘭為背景的懸疑小說，情節緩緩展開，轉折不斷。直到最後幾頁，書名苦澀的含意才完全顯現。作品探討記憶與記錄、觀看與被觀看、偶然與安排，以及藝術家挪用他人故事的倫理。小說本身會否也是一場復仇，重演了它所揭露的行為？','这部以巴黎和荷兰为背景的悬疑小说，情节缓缓展开，转折不断。直到最后几页，书名苦涩的含意才完全显现。作品探讨记忆与记录、观看与被观看、偶然与安排，以及艺术家挪用他人故事的伦理。小说本身会否也是一场复仇，重演了它所揭露的行为？'),
('eln2027Slot08','zJJawV9ay56p',736,'父親達米安自豪地宣稱家中沒有秘密。他執着於道德和秩序，卻看不見家裏的壓迫，也不了解妻子和四個孩子為了生存編造的故事。他引用甘地，宣揚教育、慈善和節儉，孩子們卻只能屈從或到危險的地方尋找自由。跨越數十年的故事，揭示家庭背後的思想、沉默和權威。','父亲达米安自豪地宣称家中没有秘密。他执着于道德和秩序，却看不见家里的压迫，也不了解妻子和四个孩子为了生存编造的故事。他引用甘地，宣扬教育、慈善和节俭，孩子们却只能屈从或到危险的地方寻找自由。跨越数十年的故事，揭示家庭背后的思想、沉默和权威。'),
('eln2027Slot09','zJJawV9ay56p',1332,'二十世紀之交，在奧匈帝國統治下的斯坦尼斯拉維夫，富裕德國醫生的女兒阿黛拉和烏克蘭孤女兼女傭斯特法妮婭，雖然身分懸殊，命運卻緊緊相連。透過不可靠的敘述者，讀者走進烏克蘭人、波蘭人、德國人和猶太人共同生活的城市，從宴會、戲劇和日常習俗看見烏克蘭與西歐的深厚聯繫。','二十世纪之交，在奥匈帝国统治下的斯坦尼斯拉维夫，富裕德国医生的女儿阿黛拉和乌克兰孤女兼女佣斯特法妮娅，虽然身分悬殊，命运却紧紧相连。透过不可靠的叙述者，读者走进乌克兰人、波兰人、德国人和犹太人共同生活的城市，从宴会、戏剧和日常习俗看见乌克兰与西欧的深厚联系。'),
('elnBook00001','vli8hfmD-XEZ',894,'陰森的廚師、受詛咒的蛋糕，還有演變成命案的鄰里晚餐。十四篇融合驚悚、推理和鬼故事的美食短篇，配上十三道食譜，讓人不禁自問，為了畢生難忘的一餐，願意付出甚麼代價？大部分食譜是素食，全部不含山埃。','阴森的厨师、受诅咒的蛋糕，还有演变成命案的邻里晚餐。十四篇融合惊悚、推理和鬼故事的美食短篇，配上十三道食谱，让人不禁自问，为了毕生难忘的一餐，愿意付出甚么代价？大部分食谱是素食，全部不含山埃。'),
('elnBook00002','vli8hfmD-XEZ',1462,'阿黛拉身患絕症，想起四十年前出生便送人的女兒特蕾莎。她離開捷克鄉村的兒子，到紐約尋找女兒。然而2029年的美國已經封閉邊境，與她年輕時私奔並演出科幻電影的地方截然不同。母親追尋美國夢，兒女則努力從一個企圖抹去她一切痕跡的國家找回她。','阿黛拉身患绝症，想起四十年前出生便送人的女儿特蕾莎。她离开捷克乡村的儿子，到纽约寻找女儿。然而2029年的美国已经封闭边境，与她年轻时私奔并演出科幻电影的地方截然不同。母亲追寻美国梦，儿女则努力从一个企图抹去她一切痕迹的国家找回她。'),
('elnBook00003','vli8hfmD-XEZ',828,'為逃離疫情期間的居家令，朵拉帶着狗搬到偏遠鄉村。老屋失修，院子雜草叢生，隔壁住着光頭黨人。她想逃離男友近乎狂熱的氣候行動，還是內心的不安？接連發生的意外，讓人看見偏見、恐懼和弱點，也看見勇於面對彼此時展現的力量。','为逃离疫情期间的居家令，朵拉带着狗搬到偏远乡村。老屋失修，院子杂草丛生，隔壁住着光头党人。她想逃离男友近乎狂热的气候行动，还是内心的不安？接连发生的意外，让人看见偏见、恐惧和弱点，也看见勇于面对彼此时展现的力量。'),
('elnBook00004','vli8hfmD-XEZ',1624,'安東尼婭·斯科特的父親是英國外交官，母親是西班牙人。她擅長重構案發經過，破解離奇命案。一名富豪的女兒兼企業高層遭綁架，案件與此前的謀殺案相連。幕後主使另有陰謀，只有安東尼婭有望在悲劇重演前找出線索，與兇手鬥智。','安东尼娅·斯科特的父亲是英国外交官，母亲是西班牙人。她擅长重构案发经过，破解离奇命案。一名富豪的女儿兼企业高层遭绑架，案件与此前的谋杀案相连。幕后主使另有阴谋，只有安东尼娅有望在悲剧重演前找出线索，与凶手斗智。'),
('elnBook00005','vli8hfmD-XEZ',863,'希爾杜是冰島偏遠西海岸唯一的刑警。她與實習生雅各布埋首查案，卻都無法逃避過去。當地一名男子被割喉，雪崩掩埋了大部分證據。兩人必須暫時放下自己的煩惱，揭開秘密，找出兇手。','希尔杜是冰岛偏远西海岸唯一的刑警。她与实习生雅各布埋首查案，却都无法逃避过去。当地一名男子被割喉，雪崩掩埋了大部分证据。两人必须暂时放下自己的烦恼，揭开秘密，找出凶手。'),
('elnBook00006','vli8hfmD-XEZ',687,'母親個性強悍，從不容忍女兒嬌氣的抱怨。她用高濃度酒精替孩子消毒傷口，那瓶盛着乙醚的深藍色玻璃瓶也成了女兒對她的記憶。這部處女作以詩意的筆觸描寫母女之間無條件的愛，以及一個有缺點、也曾失敗的女人如何始終堅持追求夢想與自由。','母亲个性强悍，从不容忍女儿娇气的抱怨。她用高浓度酒精替孩子消毒伤口，那瓶盛着乙醚的深蓝色玻璃瓶也成了女儿对她的记忆。这部处女作以诗意的笔触描写母女之间无条件的爱，以及一个有缺点、也曾失败的女人如何始终坚持追求梦想与自由。'),
('elnBook00007','vli8hfmD-XEZ',1032,'連日大雨中，一個無名偏僻村莊只剩下十來個居民。他們被困原地，密謀、犯罪、背叛，仍盼望逃走。信任一次又一次落空，眾人在小酒館醉醺醺地跳起探戈般的舞步。這支死亡之舞，徘徊在荒謬與悲劇之間。','连日大雨中，一个无名偏僻村庄只剩下十来个居民。他们被困原地，密谋、犯罪、背叛，仍盼望逃走。信任一次又一次落空，众人在小酒馆醉醺醺地跳起探戈般的舞步。这支死亡之舞，徘徊在荒谬与悲剧之间。'),
('elnBook00008','vli8hfmD-XEZ',1095,'安東尼婭帶着身有殘疾的丈夫和四個孩子離開冷漠的羅馬，來到布拉恰諾湖畔。她相信公共利益，卻教女兒蓋婭不要指望別人。蓋婭學會不抱怨、迎着暗流潛水、讀書，也學會以暴力報復不公。她親述介乎戲劇與夢境之間的青春、友誼和愛情。','安东尼娅带着身有残疾的丈夫和四个孩子离开冷漠的罗马，来到布拉恰诺湖畔。她相信公共利益，却教女儿盖娅不要指望别人。盖娅学会不抱怨、迎着暗流潜水、读书，也学会以暴力报复不公。她亲述介乎戏剧与梦境之间的青春、友谊和爱情。'),
('elnBook00009','vli8hfmD-XEZ',1142,'巴恩斯一家曾經營鎮上最大的企業，如今瀕臨破產。迪基和伊梅爾達的婚姻岌岌可危，成績優異的卡絲逐漸失控，年幼的PJ則欠下校園惡霸一筆還不起的債。昔日陰影再次浮現，這個愛爾蘭家庭的危機演變成一場悲喜劇。','巴恩斯一家曾经营镇上最大的企业，如今濒临破产。迪基和伊梅尔达的婚姻岌岌可危，成绩优异的卡丝逐渐失控，年幼的PJ则欠下校园恶霸一笔还不起的债。昔日阴影再次浮现，这个爱尔兰家庭的危机演变成一场悲喜剧。'),
('elnBook00010','vli8hfmD-XEZ',782,'歐羅巴大酒店猶如歐洲的縮影。荷蘭作家伊利亞住進這座昔日奢華的巴洛克式酒店，反思與意大利藝術史學家克莉奧破裂的戀情。中國富商王先生正在翻新酒店，昔日王侯用餐的地方擠滿旅客。當歷史成為奢侈品，歐洲是在保存文化遺產，還是把它變賣給世界各地的遊客？','欧罗巴大酒店犹如欧洲的缩影。荷兰作家伊利亚住进这座昔日奢华的巴洛克式酒店，反思与意大利艺术史学家克莉奥破裂的恋情。中国富商王先生正在翻新酒店，昔日王侯用餐的地方挤满旅客。当历史成为奢侈品，欧洲是在保存文化遗产，还是把它变卖给世界各地的游客？'),
('elnBook00011','vli8hfmD-XEZ',840,'二十六歲的自由設計師亞當在少年時確診妥瑞症。他首次參加互助小組，認識了臉上有血管瘤的安娜、脫髮的瑪爾塔和患白蝕的伊娃，翌週便搬去與她們同住。作者借自身經歷，描寫亞當如何從隱藏自己，到在家庭、工作和感情中讓人看見自己，學習接納與自愛。','二十六岁的自由设计师亚当在少年时确诊妥瑞症。他首次参加互助小组，认识了脸上有血管瘤的安娜、脱发的玛尔塔和患白蚀的伊娃，翌周便搬去与她们同住。作者借自身经历，描写亚当如何从隐藏自己，到在家庭、工作和感情中让人看见自己，学习接纳与自爱。');
INSERT INTO _elnPrize VALUES
('eln2024Spot001','International Booker Prize 2024 (with translator Michael Hofmann)','International Booker Prize 2024 (with translator Michael Hofmann)','2024年國際布克獎（與譯者 Michael Hofmann 共同獲獎）','2024年国际布克奖（与译者 Michael Hofmann 共同获奖）'),
('eln2024Spot002','European Union Prize for Literature 2017; EBRD Literature Prize 2023 (with translator Alex Zucker)','European Union Prize for Literature 2017
EBRD Literature Prize 2023 (with translator Alex Zucker)','2017年歐盟文學獎
2023年歐洲復興開發銀行文學獎（與譯者 Alex Zucker 共同獲獎）','2017年欧盟文学奖
2023年欧洲复兴开发银行文学奖（与译者 Alex Zucker 共同获奖）'),
('eln2024Spot003','Premio Campiello 2022','Premio Campiello 2022','2022年坎皮耶洛文學獎','2022年坎皮耶洛文学奖'),
('eln2025Book004','Shortlisted for the International Booker Prize 2025','Shortlisted for the International Booker Prize 2025','入圍2025年國際布克獎決選','入围2025年国际布克奖决选'),
('eln2025Book006','Kalevi Jäntti Prize; Tähtifantasia Prize; Jarkko Laine Prize','Kalevi Jäntti Prize
Tähtifantasia Prize
Jarkko Laine Prize','Kalevi Jäntti 文學獎
Tähtifantasia 獎
Jarkko Laine 文學獎','Kalevi Jäntti 文学奖
Tähtifantasia 奖
Jarkko Laine 文学奖'),
('eln2025Book010','Author: Nobel Prize in Literature 1998','Author: Nobel Prize in Literature 1998','作者獲1998年諾貝爾文學獎','作者获1998年诺贝尔文学奖'),
('eln2025Book013','Author: Nobel Prize in Literature 1996','Author: Nobel Prize in Literature 1996','作者獲1996年諾貝爾文學獎','作者获1996年诺贝尔文学奖'),
('eln2027BookCZ','Magnesia Litera, Prose Book of the Year 2013','Magnesia Litera, Prose Book of the Year 2013','2013年 Magnesia Litera 年度散文作品獎','2013年 Magnesia Litera 年度散文作品奖'),
('eln2027BookDE','The German Book Prize, 2024','The German Book Prize, 2024','2024年德國圖書獎','2024年德国图书奖'),
('eln2027Slot02','2024 Prix Renaudot and international Choix Goncourt awards.','2024 Prix Renaudot and international Choix Goncourt awards.','2024年雷諾多文學獎及多個國際龔古爾選擇獎','2024年雷诺多文学奖及多个国际龚古尔选择奖'),
('eln2027Slot04','Author is the winner of 2025 Nobel Prize in Literature

A Washington Post Notable Book of 2024

A Publishers Weekly Best Book of 2024','Author is the winner of 2025 Nobel Prize in Literature
A Washington Post Notable Book of 2024
A Publishers Weekly Best Book of 2024','作者獲2025年諾貝爾文學獎
《華盛頓郵報》2024年值得關注的圖書
《出版人週刊》2024年最佳圖書','作者获2025年诺贝尔文学奖
《华盛顿邮报》2024年值得关注的图书
《出版人周刊》2024年最佳图书'),
('eln2027Slot05','Premio Bancarella 2023 (La portalettere)','Premio Bancarella 2023 (La portalettere)','2023年班卡雷拉文學獎（La portalettere）','2023年班卡雷拉文学奖（La portalettere）'),
('eln2027Slot06','Eason Novel of the Year, Irish Book Awards 2026','Eason Novel of the Year, Irish Book Awards 2026','2026年愛爾蘭圖書獎 Eason 年度小說','2026年爱尔兰图书奖 Eason 年度小说'),
('eln2027Slot07','• 2026 Edgar Allan Poe Awards: Nominee for Best Paperback Original.
• 2026 Dublin Literary Award: Longlisted.
• 2024 Libris Literature Prize: Shortlisted (for the original Dutch edition, Luister).
• 2024 NS Publiekprijs: Nominated (for Luister).
• Best-of Lists: Named a Publishers Weekly Best Book of 2025 / Best Mystery/Thriller selection, and recognized among the top books of 2023 in the Netherlands by outlets including Het Parool, de Volkskrant, Trouw, and NRC','2026 Edgar Allan Poe Awards: Nominee for Best Paperback Original.
2026 Dublin Literary Award: Longlisted.
2024 Libris Literature Prize: Shortlisted (for the original Dutch edition, Luister).
2024 NS Publiekprijs: Nominated (for Luister).
Best-of Lists: Named a Publishers Weekly Best Book of 2025 / Best Mystery/Thriller selection, and recognized among the top books of 2023 in the Netherlands by outlets including Het Parool, de Volkskrant, Trouw, and NRC','獲2026年愛倫坡獎最佳平裝原創小說提名
入選2026年都柏林文學獎初選名單
荷蘭文原版 Luister 入圍2024年 Libris 文學獎決選
Luister 獲2024年 NS 讀者獎提名
入選《出版人週刊》2025年最佳圖書及最佳推理／驚悚小說，並獲 Het Parool、de Volkskrant、Trouw 和 NRC 等荷蘭媒體選為2023年最佳圖書之一','获2026年爱伦坡奖最佳平装原创小说提名
入选2026年都柏林文学奖初选名单
荷兰文原版 Luister 入围2024年 Libris 文学奖决选
Luister 获2024年 NS 读者奖提名
入选《出版人周刊》2025年最佳图书及最佳推理／惊悚小说，并获 Het Parool、de Volkskrant、Trouw 和 NRC 等荷兰媒体选为2023年最佳图书之一'),
('eln2027Slot09','2014, Winner of the BBC Ukraine Book of the Year Award
2015, Winner of the Joseph Conrad Korzeniowski Literary Prize
2015, Winner of the Lesia and Petro Kovaliv Award
2017, Winner of the Visegrad Eastern Partnership Literary Award','2014, Winner of the BBC Ukraine Book of the Year Award
2015, Winner of the Joseph Conrad Korzeniowski Literary Prize
2015, Winner of the Lesia and Petro Kovaliv Award
2017, Winner of the Visegrad Eastern Partnership Literary Award','2014年 BBC 烏克蘭年度圖書獎
2015年 Joseph Conrad Korzeniowski 文學獎
2015年 Lesia 與 Petro Kovaliv 獎
2017年維謝格拉德東部夥伴關係文學獎','2014年 BBC 乌克兰年度图书奖
2015年 Joseph Conrad Korzeniowski 文学奖
2015年 Lesia 与 Petro Kovaliv 奖
2017年维谢格拉德东部伙伴关系文学奖');
INSERT INTO _elnLabel VALUES
('Belgium & Slovenia','比利時與斯洛文尼亞','比利时与斯洛文尼亚'),
('Czechia','捷克','捷克'),
('France','法國','法国'),
('Finland','芬蘭','芬兰'),
('Germany','德國','德国'),
('Hungary','匈牙利','匈牙利'),
('Italy','意大利','意大利'),
('Ireland','愛爾蘭','爱尔兰'),
('The Netherlands','荷蘭','荷兰'),
('Spain','西班牙','西班牙'),
('Ukraine','烏克蘭','乌克兰'),
('Belgium','比利時','比利时'),
('Portugal','葡萄牙','葡萄牙'),
('Switzerland','瑞士','瑞士'),
('Poland','波蘭','波兰'),
('Goethe-Institut Hongkong','香港歌德學院','香港歌德学院'),
('Consulate General of Czechia','捷克駐香港總領事館','捷克驻香港总领事馆'),
('Italian Cultural Institute of Hong Kong','香港意大利文化中心','香港意大利文化中心'),
('Alliance Francaise','法國文化協會','法国文化协会'),
('Consulate General of Hungary in Hong Kong','匈牙利駐香港總領事館','匈牙利驻香港总领事馆'),
('Consulate General of Ireland in Hong Kong','愛爾蘭駐香港總領事館','爱尔兰驻香港总领事馆'),
('Consulate General of the Netherlands in Hong Kong','荷蘭駐香港總領事館','荷兰驻香港总领事馆'),
('Consulate General of Spain in Hong Kong and Macao','西班牙駐香港及澳門總領事館','西班牙驻香港及澳门总领事馆'),
('The Ukrainian Society of Hong Kong','香港烏克蘭協會','香港乌克兰协会'),
('Crime','犯罪小說','犯罪小说'),
('Science Fiction','科幻小說','科幻小说'),
('Memoir','回憶錄','回忆录'),
('Literary Fiction','文學小說','文学小说'),
('Satire','諷刺文學','讽刺文学'),
('Fantasy','奇幻小說','奇幻小说'),
('Historical Fiction','歷史小說','历史小说'),
('Biography','傳記','传记'),
('Romance','愛情小說','爱情小说'),
('Mystery','推理小說','推理小说'),
('Magical Realism','魔幻寫實主義','魔幻写实主义'),
('Dystopian','反烏托邦小說','反乌托邦小说');

-- Run only after all editions and accepted heads exist. Reruns cannot replace manual edits.
CREATE TABLE _elnRun(project TEXT PRIMARY KEY,token TEXT,actor TEXT);
INSERT INTO _elnRun SELECT p.id,'eln-catalogue-v2',c.actorId FROM project p
 JOIN revisionChangeSet c ON c.id='eln-2027-books-v1'
 WHERE p.code='eln' AND p.id='vGBvWfSZNELM'
 AND EXISTS(SELECT 1 FROM eventPublic WHERE id='eln-2027')
 AND NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-catalogue-v2')
 AND (SELECT count(*) FROM _elnBook b JOIN feature f ON f.id=b.id AND f.layerId=b.layerId
 JOIN featureRevision r ON f.currentRevisionId=r.id AND r.featureId=f.id WHERE f.projectId=p.id)=37;
CREATE TABLE _elnCheck(ok INTEGER NOT NULL CHECK(ok=1));
CREATE TABLE _elnRetired(id TEXT PRIMARY KEY);
INSERT INTO _elnRetired SELECT id FROM property WHERE projectId IN(SELECT project FROM _elnRun)
 AND id IN ('PLifDO417BbU','w7L3$qPA41ij','Wvsnoy64ilyJ','K0ceBm5NQFlF','eln_readerName','eln_readerBio',
 'eln_nominationStatus','eln_editionDate','eln_publicationDate','eln_editionSources','eln_otherEditions',
 'eln_hostName','eln_room','eln_venueName','eln_venueAddress');
INSERT INTO _elnCheck SELECT NOT EXISTS(SELECT 1 FROM featureProperty WHERE propertyId IN _elnRetired AND featureId NOT IN (SELECT id FROM _elnBook)
 AND (featureId!='13RxOcsxjHLi' OR coalesce(value,'')!='' OR propertyValueId IS NOT NULL OR valueJson IS NOT NULL))
 AND NOT EXISTS(SELECT 1 FROM featurePropertyI18n WHERE propertyId IN _elnRetired AND featureId NOT IN (SELECT id FROM _elnBook) AND coalesce(value,'')!='')
 AND NOT EXISTS(SELECT 1 FROM eventProperty WHERE propertyId IN _elnRetired)
 AND NOT EXISTS(SELECT 1 FROM projectProperty WHERE propertyId IN _elnRetired AND projectId<>project)
 AND NOT EXISTS(SELECT 1 FROM _elnBook b LEFT JOIN featurePropertyI18n t ON t.featureId=b.id AND t.propertyId='ZkXV20T2Bsa7' AND t.locale='en' WHERE length(t.value) IS NOT b.n)
 FROM _elnRun;
INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT token,actor,'migration','ELN multilingual books, hosts and People',datetime('now') FROM _elnRun;
INSERT INTO propertyCatalogRevisionWrite SELECT 'project',project,token FROM _elnRun;
INSERT INTO projectRevisionWrite SELECT project,token,token,currentRevisionId FROM _elnRun JOIN projectRevisionHead ON projectId=project;
INSERT INTO layerRevisionWrite SELECT layerId,token,token||'-'||layerId,currentRevisionId FROM layerRevisionHead,_elnRun WHERE layerId IN(SELECT layerId FROM _elnBook);
INSERT INTO featureRevisionWriteScope SELECT f.id,token FROM feature f JOIN _elnRun ON f.projectId=project
 WHERE f.id IN (SELECT id FROM _elnBook) OR (f.id='13RxOcsxjHLi' AND EXISTS(SELECT 1 FROM featureProperty WHERE featureId=f.id AND propertyId IN _elnRetired));

-- Retain original locale maps. Never infer identity from names alone.
CREATE TABLE _elnCredit(fid TEXT,edition TEXT,role TEXT,person TEXT,names TEXT,bios TEXT,visible INTEGER,PRIMARY KEY(fid,role));
WITH source AS (
 SELECT f.id fid,f.layerId,coalesce((SELECT programmeId FROM programmeLayer WHERE layerId=f.layerId),'layer-'||f.layerId) edition,
 p.id pid,coalesce((SELECT json_group_object(locale,value) FROM featurePropertyI18n WHERE featureId=f.id AND propertyId=p.id AND value!='' HAVING count(*)>0),
 CASE WHEN trim(v.value)!='' THEN json_object('en',v.value) END) content,
 f.isPublished AND NOT f.isDraft AND NOT f.isArchived AND l.isPublished AND NOT l.isArchived AND p.audience='public'
 AND pp.isEnabled AND coalesce(lp.isVisible,0) visible
 FROM feature f JOIN _elnRun ON project=f.projectId JOIN layer l ON l.id=f.layerId
 JOIN featureProperty v ON v.featureId=f.id JOIN property p ON p.id=v.propertyId AND p.projectId=f.projectId
 JOIN projectProperty pp ON pp.propertyId=p.id AND pp.projectId=f.projectId LEFT JOIN layerProperty lp ON lp.layerId=l.id AND lp.propertyId=p.id
 WHERE f.id IN (SELECT id FROM _elnBook)),
credits AS (
 SELECT n.fid,n.edition,CASE WHEN n.pid='PLifDO417BbU' THEN 'author' ELSE 'performer' END role,n.content names,coalesce(b.content,'{}') bios,n.visible AND coalesce(b.visible,1) visible
 FROM source n LEFT JOIN source b ON b.fid=n.fid AND b.pid=CASE n.pid WHEN 'PLifDO417BbU' THEN 'w7L3$qPA41ij' WHEN 'eln_readerName' THEN 'eln_readerBio' ELSE 'K0ceBm5NQFlF' END
 WHERE n.pid IN ('PLifDO417BbU','Wvsnoy64ilyJ','eln_readerName') AND n.content IS NOT NULL)
INSERT INTO _elnCredit SELECT fid,edition,role,CASE
 WHEN role='performer' AND fid IN ('eln2025Book013','elnBook00007','elnBook00011') THEN NULL
 ELSE 'eln-'||CASE role WHEN 'performer' THEN 'reader' ELSE role END||'-'||CASE
 WHEN role='author' AND fid='elnBook00007' AND bios LIKE '%Gyula%' THEN 'eln2027Slot04'
 WHEN role='performer' AND fid IN ('eln2025Book003','elnBook00006') AND bios LIKE '%Psycho in Paradise%' THEN 'eln2027Slot02'
 WHEN role='performer' AND fid IN ('eln2025Book004','elnBook00008') AND bios LIKE '%CUHK%' THEN 'eln2027Slot05'
 WHEN role='performer' AND fid='elnBook00010' AND bios LIKE '%synthetic lifeform%' THEN 'eln2027Slot07'
 WHEN role='performer' AND fid='eln2025Book005' AND bios LIKE '%VULGO%' THEN 'eln2027Slot04'
 ELSE fid END END,names,bios,visible FROM credits;
INSERT INTO _elnCheck SELECT (SELECT count(*) FROM _elnCredit WHERE role='author')=37
 AND (SELECT count(*) FROM _elnCredit WHERE role='performer')=30 FROM _elnRun;
-- A pre-existing author or reader assignment takes precedence over imported defaults.
UPDATE _elnCredit AS c SET person=(SELECT a.personId FROM personAppearance a WHERE a.edition=c.edition AND a.featureId=c.fid AND a.role IN('reader','performer') ORDER BY a.role LIMIT 1)
 WHERE role='performer' AND EXISTS(SELECT 1 FROM personAppearance a WHERE a.edition=c.edition AND a.featureId=c.fid AND a.role IN('reader','performer'));
INSERT INTO person SELECT person,project,1,json_object('name',json(names),'bio',json(bios),'portrait','','socials',json('{}'),'published',json(CASE WHEN visible THEN 'true' ELSE 'false' END)),actor
 FROM _elnCredit c,_elnRun WHERE person IS NOT NULL AND NOT EXISTS(SELECT 1 FROM person p WHERE p.id=c.person)
 AND fid=(SELECT fid FROM _elnCredit b WHERE b.person=c.person ORDER BY b.visible DESC,b.fid LIMIT 1);
-- Unresolved ensembles and mismatched biographies keep display credits only. Original bios remain in immutable history.
INSERT INTO personAppearance
 SELECT project,c.edition,c.fid,c.role,c.person,1,
 json_object('socials',json('{}'),'published',json(CASE WHEN c.visible THEN 'true' ELSE 'false' END),
 'name',json(c.names),'bio',json(CASE WHEN c.person IS NULL THEN '{}' ELSE c.bios END)),actor
 FROM _elnCredit c,_elnRun WHERE NOT EXISTS(SELECT 1 FROM personAppearance a WHERE a.edition=c.edition AND a.featureId=c.fid
 AND (a.role=c.role OR (c.role='performer' AND a.role='reader')));
UPDATE personAppearance AS a SET overrides=json_remove(overrides,'$.name','$.bio'),version=version+1
 WHERE projectId IN(SELECT project FROM _elnRun) AND EXISTS(SELECT 1 FROM _elnCredit c JOIN person p ON p.id=c.person
 WHERE c.fid=a.featureId AND c.edition=a.edition AND c.role=a.role AND p.id=a.personId
 AND json_extract(p.profile,'$.name')=c.names AND json_extract(p.profile,'$.bio')=c.bios
 AND json_extract(a.overrides,'$.name')=c.names AND json_extract(a.overrides,'$.bio')=c.bios AND a.version=1);

-- Reuse the project classifier and preserve valid single selections. Italian and English institute names refer to one host.
CREATE TABLE _elnChoices(pid TEXT,label TEXT,PRIMARY KEY(pid,label));
INSERT INTO _elnChoices SELECT DISTINCT 'eln2024HostProp',CASE value WHEN 'Istituto Italiano di Cultura Hong Kong' THEN 'Italian Cultural Institute of Hong Kong' ELSE value END
 FROM featureProperty,_elnRun WHERE propertyId='eln_hostName' AND featureId IN (SELECT id FROM _elnBook) AND trim(value)!='';
-- ISBN-matched Hardcover works via hardcover.bookinfo.pro/book/isbn/. Only explicit literary genres, no places, formats or moods.
CREATE TABLE _elnGenres(isbn TEXT PRIMARY KEY,slug TEXT,author TEXT,genres TEXT);
INSERT INTO _elnGenres VALUES
 ('9780811238533','kairos-jenny-erpenbeck','Jenny Erpenbeck','["Literary Fiction","Historical Fiction","Romance"]'),
 ('9781644214671','sad-tiger','Neige Sinno','["Biography"]'),
 ('9781632063434','fishing-for-the-little-pike-2019','Juhani Karila','["Fantasy","Magical Realism","Crime","Mystery"]'),
 ('9781784871789','death-with-interruptions','José Saramago','["Fantasy","Science Fiction","Dystopian","Literary Fiction"]'),
 ('9782246831457','jacaranda-2024','Gaël Faye','["Historical Fiction","Literary Fiction"]'),
 ('9780593320648','land-a-novel-2026','Maggie O''Farrell','["Literary Fiction","Magical Realism","Historical Fiction"]');
INSERT INTO _elnChoices SELECT DISTINCT 'ROKJk1yKoRyh',j.value FROM _elnGenres g,json_each(g.genres) j,_elnRun;
WITH missing AS (SELECT pid,label,row_number() OVER(PARTITION BY pid ORDER BY label) n FROM _elnChoices c WHERE NOT EXISTS(
 SELECT 1 FROM propertyValue v WHERE v.propertyId=c.pid AND lower(trim(v.value))=lower(c.label)))
INSERT INTO propertyValue(id,propertyId,rank,value)
 SELECT 'eln-'||pid||'-'||n,pid,(SELECT coalesce(max(rank),-1) FROM propertyValue WHERE propertyId=pid)+n,label FROM missing;
UPDATE property SET isTranslatable=1 WHERE projectId IN(SELECT project FROM _elnRun) AND id IN('ROKJk1yKoRyh','eln_language','eln_awards');
UPDATE property SET component='ListField',dataType='list',cardinality='many' WHERE projectId IN(SELECT project FROM _elnRun) AND id='eln_awards';
INSERT INTO propertyValueI18n(propertyValueId,locale,value,valueGen)
 SELECT v.id,j.value,CASE j.value WHEN 'en' THEN en WHEN 'zh-hant' THEN hant ELSE hans END,0
 FROM propertyValue v JOIN _elnLabel ON lower(trim(v.value))=lower(en),json_each('["en","zh-hant","zh-hans"]') j,_elnRun
 WHERE v.propertyId IN('ROKJk1yKoRyh','eln2024HostProp','j608565AMXfN')
 ON CONFLICT(propertyValueId,locale) DO UPDATE SET value=excluded.value,valueGen=0
 WHERE coalesce(propertyValueI18n.value,'') IN ('',(SELECT value FROM propertyValue WHERE id=excluded.propertyValueId));
WITH labels(pid,hant,hans) AS (VALUES('eln_awards','獎項','奖项'),('eln_language','版本語言','版本语言'),('eln_bookTitle','書名','书名'),('eln_publisher','出版社','出版社'),('eln_translator','譯者','译者'),('eln_isbn','ISBN','ISBN'))
INSERT INTO propertyI18n(propertyId,locale,label,labelGen,placeholder,placeholderGen)
 SELECT pid,j.value,CASE j.value WHEN 'zh-hant' THEN hant ELSE hans END,0,'',0 FROM labels,json_each('["zh-hant","zh-hans"]') j,_elnRun WHERE true
 ON CONFLICT(propertyId,locale) DO NOTHING;
INSERT INTO layerProperty(layerId,propertyId,isVisible,isUserContributable)
 SELECT DISTINCT b.layerId,p.id,1,0 FROM _elnBook b,property p,_elnRun WHERE p.id IN('eln_language','eln2024HostProp','ROKJk1yKoRyh','eln_awards')
 ON CONFLICT(layerId,propertyId) DO UPDATE SET isVisible=1;
INSERT INTO featureProperty(featureId,propertyId,propertyValueId)
 SELECT f.featureId,'eln2024HostProp',v.id FROM featureProperty f JOIN propertyValue v ON v.propertyId='eln2024HostProp'
 AND lower(trim(v.value))=lower(CASE f.value WHEN 'Istituto Italiano di Cultura Hong Kong' THEN 'Italian Cultural Institute of Hong Kong' ELSE f.value END),_elnRun
 WHERE f.propertyId='eln_hostName' AND f.featureId IN (SELECT id FROM _elnBook)
 ON CONFLICT(featureId,propertyId) DO UPDATE SET propertyValueId=excluded.propertyValueId WHERE featureProperty.propertyValueId IS NULL AND coalesce(featureProperty.value,'')='' AND featureProperty.valueJson IS NULL;
INSERT INTO featureProperty(featureId,propertyId,propertyValueId)
 SELECT i.featureId,v.propertyId,v.id FROM featureProperty i JOIN _elnGenres g ON g.isbn=i.value
 JOIN featureProperty a ON a.featureId=i.featureId AND a.propertyId='PLifDO417BbU' AND a.value=g.author
 JOIN propertyValue v ON v.propertyId='ROKJk1yKoRyh' AND v.value=json_extract(g.genres,'$[0]'),_elnRun
 WHERE i.propertyId='eln_isbn' AND i.featureId IN (SELECT id FROM _elnBook)
 ON CONFLICT(featureId,propertyId) DO UPDATE SET propertyValueId=excluded.propertyValueId WHERE featureProperty.propertyValueId IS NULL AND coalesce(featureProperty.value,'')='' AND featureProperty.valueJson IS NULL;

-- Store list entries as normalized lines in each locale. Preserve edited awards as a single entry if the reviewed source changed.
INSERT INTO featureProperty(featureId,propertyId,value)
 SELECT id,'eln_language',NULL FROM _elnBook,_elnRun WHERE true ON CONFLICT(featureId,propertyId) DO UPDATE SET value=NULL;
WITH translations AS (
 SELECT id,'eln_language' pid,'English' en,'英文' hant,'英文' hans FROM _elnBook
 UNION ALL SELECT b.id,'ZkXV20T2Bsa7',NULL,b.hant,b.hans FROM _elnBook b
 UNION ALL SELECT a.id,'eln_awards',a.en,a.hant,a.hans FROM _elnPrize a JOIN featureProperty f ON f.featureId=a.id AND f.propertyId='eln_awards' AND f.value=a.original
 UNION ALL SELECT featureId,'eln_awards',value,NULL,NULL FROM featureProperty WHERE propertyId='eln_awards' AND value!='' AND featureId IN(SELECT id FROM _elnBook)
),localized AS (SELECT translations.id,pid,j.value locale,CASE j.value WHEN 'en' THEN en WHEN 'zh-hant' THEN hant ELSE hans END text FROM translations,json_each('["en","zh-hant","zh-hans"]') j)
INSERT INTO featurePropertyI18n(featureId,propertyId,locale,value,valueGen)
 SELECT id,pid,locale,text,0 FROM localized,_elnRun WHERE text IS NOT NULL
 ON CONFLICT(featureId,propertyId,locale) DO UPDATE SET value=excluded.value,valueGen=0
 WHERE excluded.propertyId='eln_language' OR coalesce(featurePropertyI18n.value,'')='';
UPDATE featureProperty SET value=NULL WHERE propertyId='eln_awards' AND featureId IN(SELECT id FROM _elnBook,_elnRun);
-- Remove current projections only. Neither prior accepted heads nor manual location bindings are rewritten.
DELETE FROM featurePropertyI18n WHERE propertyId IN _elnRetired;
DELETE FROM featureProperty WHERE propertyId IN _elnRetired;
DELETE FROM layerProperty WHERE propertyId IN _elnRetired;
DELETE FROM projectProperty WHERE propertyId IN _elnRetired;
DELETE FROM propertyI18n WHERE propertyId IN _elnRetired;
DELETE FROM property WHERE id IN _elnRetired;

-- Rebuild the changed property definitions from the existing catalogue and localized options.
CREATE TABLE _elnDefinition(pid TEXT PRIMARY KEY,entry TEXT);
INSERT INTO _elnDefinition
 SELECT p.id,json_set(j.value,'$.record.component',p.component,'$.record.dataType',p.dataType,
 '$.record.cardinality',p.cardinality,'$.record.isTranslatable',json(CASE p.isTranslatable WHEN 1 THEN 'true' ELSE 'false' END),
 '$.i18n',(SELECT json_group_object(locale,json_object('label',label,'labelGen',json(CASE labelGen WHEN 1 THEN 'true' ELSE 'false' END),
 'placeholder',placeholder,'placeholderGen',json(CASE placeholderGen WHEN 1 THEN 'true' ELSE 'false' END))) FROM propertyI18n WHERE propertyId=p.id),
 '$.values',(SELECT json_group_object(v.id,json_object('record',json_object('rank',v.rank,'value',v.value),'i18n',
 (SELECT json_group_object(locale,json_object('value',t.value,'valueGen',json(CASE t.valueGen WHEN 1 THEN 'true' ELSE 'false' END))) FROM propertyValueI18n t WHERE t.propertyValueId=v.id)))
 FROM propertyValue v WHERE v.propertyId=p.id))
 FROM _elnRun JOIN propertyCatalogRevisionHead h ON h.scope='project' AND h.resourceId=project
 JOIN propertyCatalogRevision r ON r.id=h.currentRevisionId,json_each(r.content) j JOIN property p ON p.id=j.key AND p.projectId=project;
INSERT INTO propertyCatalogRevision SELECT token,'project',project,currentRevisionId,token,(SELECT json_group_object(pid,json(entry)) FROM _elnDefinition)
 FROM _elnRun JOIN propertyCatalogRevisionHead ON scope='project' AND resourceId=project;
UPDATE propertyCatalogRevisionHead SET currentRevisionId=token,generation=generation+1 FROM _elnRun WHERE scope='project' AND resourceId=project;
INSERT INTO projectRevision(id,projectId,previousRevisionId,changeSetId,content)
 SELECT token,project,r.id,token,json_set(r.content,'$.properties',(SELECT json_group_object(key,json(value)) FROM json_each(r.content,'$.properties') WHERE key NOT IN _elnRetired))
 FROM _elnRun JOIN projectRevisionHead h ON h.projectId=project JOIN projectRevision r ON r.id=h.currentRevisionId;
UPDATE projectRevisionHead SET currentRevisionId=token,generation=generation+1 FROM _elnRun WHERE projectId=project;
INSERT INTO layerRevision(id,layerId,previousRevisionId,changeSetId,content)
 SELECT w.revisionId,w.layerId,r.id,w.token,json_set(r.content,'$.properties',(SELECT json_group_object(propertyId,json_object(
 'isVisible',json(CASE isVisible WHEN 1 THEN 'true' ELSE 'false' END),'isUserContributable',json(CASE isUserContributable WHEN 1 THEN 'true' ELSE 'false' END)))
 FROM layerProperty lp WHERE lp.layerId=w.layerId))
 FROM layerRevisionWrite w JOIN layerRevision r ON r.id=w.baselineRevisionId WHERE w.token IN(SELECT token FROM _elnRun);
UPDATE layerRevisionHead SET currentRevisionId=w.revisionId,generation=generation+1 FROM layerRevisionWrite w WHERE w.token IN(SELECT token FROM _elnRun) AND w.layerId=layerRevisionHead.layerId;

-- Version two renders the book and country. The public author suffix comes from the live appearance, never an obsolete field.
INSERT INTO displayTemplateRevision SELECT templateId,2,replace(definition,'pair(properties.eln_bookTitle, properties.PLifDO417BbU, \" by \") ?? properties.eln_bookTitle','properties.eln_bookTitle'),actor,datetime('now')
 FROM displayTemplateRevision,_elnRun WHERE templateId='eln-2027-books-v1' AND version=1;
UPDATE displayTemplate SET version=2 WHERE id='eln-2027-books-v1' AND version=1 AND EXISTS(SELECT 1 FROM _elnRun);
UPDATE featureIntentPolicy SET namingRules=json_set(namingRules,'$.object.registry.version',2,'$.place.registry.version',2),version=version+1,actorId=actor
 FROM _elnRun WHERE scopeType='layer' AND scopeId='zJJawV9ay56p' AND json_extract(namingRules,'$.object.registry.id')='eln-2027-books-v1' AND json_extract(namingRules,'$.place.registry.id')='eln-2027-books-v1';
INSERT INTO featureIntentPolicyRevision(id,scopeType,scopeId,definition,version,actorId,namingRules)
 SELECT token,scopeType,scopeId,definition,version,actor,namingRules FROM featureIntentPolicy,_elnRun WHERE scopeType='layer' AND scopeId='zJJawV9ay56p';
UPDATE featureDisplayTemplateOutput AS g SET templateVersion=2,title=(SELECT c.value||': '||b.value FROM featureProperty b
 JOIN featureProperty f ON f.featureId=b.featureId AND f.propertyId='j608565AMXfN' JOIN propertyValue c ON c.id=f.propertyValueId
 WHERE b.featureId=g.featureId AND b.propertyId='eln_bookTitle')
 WHERE templateId='eln-2027-books-v1' AND templateVersion=1 AND featureId IN(SELECT id FROM _elnBook,_elnRun);
UPDATE feature SET nameTemplate=json_set(nameTemplate,'$.rule.registry.version',2)
 WHERE id IN(SELECT id FROM _elnBook,_elnRun) AND json_extract(nameTemplate,'$.rule.registry.id')='eln-2027-books-v1';

-- Replace only the changed selection snapshots and keep all unrelated content, gallery pins and placement.
CREATE TABLE _elnFields(fid TEXT,pid TEXT,entry TEXT,PRIMARY KEY(fid,pid));
INSERT INTO _elnFields
 SELECT f.id,j.key,j.value FROM feature f JOIN featureRevision r ON r.id=f.currentRevisionId,json_each(r.content,'$.properties') j
 WHERE f.id IN(SELECT featureId FROM featureRevisionWriteScope WHERE token IN(SELECT token FROM _elnRun))
 AND j.key NOT IN _elnRetired AND (j.key NOT IN('eln_awards','eln_language','j608565AMXfN','ROKJk1yKoRyh','eln2024HostProp') OR f.id NOT IN(SELECT id FROM _elnBook));
INSERT INTO _elnFields
 SELECT fp.featureId,pid,json_object('selection',json_object('value',fp.value,'valueJson',fp.valueJson,'propertyValueId',fp.propertyValueId,
 'definition',json_set(json_remove(json_extract(d.entry,'$.record'),'$.projectId','$.organisationId','$.hubId','$.scope','$.isUserContributable','$.isDefaultEnabled'),
 '$.labels',(SELECT json_group_object(locale,json_object('value',label,'generated',json(CASE labelGen WHEN 1 THEN 'true' ELSE 'false' END))) FROM propertyI18n WHERE propertyId=pid),
 '$.selectedOption',json((SELECT json_object('id',v.id,'value',v.value,'translations',(SELECT json_group_object(locale,json_object('value',t.value,'generated',json(CASE valueGen WHEN 1 THEN 'true' ELSE 'false' END)))
 FROM propertyValueI18n t WHERE t.propertyValueId=v.id)) FROM propertyValue v WHERE v.id=fp.propertyValueId)))),
 'translations',(SELECT json_group_object(locale,json_object('value',t.value,'generated',json(CASE valueGen WHEN 1 THEN 'true' ELSE 'false' END))) FROM featurePropertyI18n t WHERE t.featureId=fp.featureId AND t.propertyId=pid))
 FROM featureProperty fp JOIN _elnDefinition d ON d.pid=fp.propertyId WHERE fp.featureId IN(SELECT id FROM _elnBook)
 AND pid IN('eln_awards','eln_language','j608565AMXfN','ROKJk1yKoRyh','eln2024HostProp');
UPDATE _elnFields AS x SET entry=json_set(entry,'$.translations',(SELECT json_group_object(locale,json_object('value',t.value,'generated',json(CASE valueGen WHEN 1 THEN 'true' ELSE 'false' END))) FROM featurePropertyI18n t WHERE t.featureId=x.fid AND t.propertyId=x.pid)) WHERE pid='ZkXV20T2Bsa7';
INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence)
 SELECT token||'-'||f.id,f.id,r.id,token,json_set(r.content,'$.properties',(SELECT json_group_object(pid,json(entry)) FROM _elnFields WHERE fid=f.id),
 '$.profile.nameTemplate',json(f.nameTemplate)),r.recordState,f.revisionVersion+1 FROM feature f JOIN featureRevision r ON r.id=f.currentRevisionId
 JOIN featureRevisionWriteScope w ON w.featureId=f.id WHERE w.token IN(SELECT token FROM _elnRun);
UPDATE feature SET currentRevisionId=token||'-'||id,revisionVersion=revisionVersion+1 FROM featureRevisionWriteScope w WHERE w.featureId=feature.id AND w.token IN(SELECT token FROM _elnRun);
DELETE FROM featureRevisionWriteScope WHERE token IN(SELECT token FROM _elnRun);
DELETE FROM propertyCatalogRevisionWrite WHERE token IN(SELECT token FROM _elnRun);
DELETE FROM projectRevisionWrite WHERE token IN(SELECT token FROM _elnRun);
DELETE FROM layerRevisionWrite WHERE token IN(SELECT token FROM _elnRun);

-- Preserve the shared naming projection, adding only the published author of the pinned ELN template.
DROP VIEW featureComputedName;
CREATE VIEW featureComputedName AS
SELECT legacy.featureId,legacy.locale,
 CASE WHEN i.nameOverride IS NOT NULL AND f.nameTemplate IS NOT NULL THEN i.nameOverride
 WHEN f.projectId='vGBvWfSZNELM' AND g.templateId='eln-2027-books-v1' AND g.templateVersion=2 THEN
 g.title||coalesce((SELECT ' by '||nullif(trim(coalesce(json_extract(names,'$."'||i.locale||'"'),json_extract(names,'$.en'))),'')
 FROM (SELECT CASE WHEN json_type(a.overrides,'$.name') IS NULL THEN json_extract(p.profile,'$.name') ELSE json_extract(a.overrides,'$.name') END names
 FROM personAppearance a JOIN person p ON p.id=a.personId AND p.projectId=a.projectId
 WHERE a.projectId=f.projectId AND a.featureId=f.id AND a.role='author' AND a.edition='eln-2027'
 AND json_extract(a.overrides,'$.published')=1 AND json_extract(p.profile,'$.published')=1)),'')
 ELSE COALESCE(g.title,legacy.title) END title
FROM featureLegacyComputedName legacy
JOIN feature f ON f.id=legacy.featureId
JOIN featureI18n i ON i.featureId=legacy.featureId AND i.locale=legacy.locale
LEFT JOIN featureDisplayTemplateOutput g ON g.featureId=f.id AND g.locale=i.locale
 AND g.templateId=json_extract(f.nameTemplate,'$.rule.registry.id')
 AND g.templateVersion=json_extract(f.nameTemplate,'$.rule.registry.version')
 AND EXISTS(SELECT 1 FROM displayTemplate t WHERE t.id=g.templateId AND (t.organisationId IS NULL OR t.organisationId=f.organisationId));
CREATE TRIGGER IF NOT EXISTS eln_author_profile AFTER UPDATE OF profile ON person WHEN NEW.projectId='vGBvWfSZNELM' BEGIN
 UPDATE featureI18n SET title=(SELECT title FROM featureComputedName n WHERE n.featureId=featureI18n.featureId AND n.locale=featureI18n.locale)
 WHERE featureId IN(SELECT featureId FROM personAppearance WHERE personId=NEW.id AND role='author' AND edition='eln-2027');
END;
CREATE TRIGGER IF NOT EXISTS eln_author_credit AFTER UPDATE ON personAppearance WHEN NEW.projectId='vGBvWfSZNELM' AND NEW.role='author' AND NEW.edition='eln-2027' BEGIN
 UPDATE featureI18n SET title=(SELECT title FROM featureComputedName n WHERE n.featureId=NEW.featureId AND n.locale=featureI18n.locale) WHERE featureId=NEW.featureId;
END;
CREATE TRIGGER IF NOT EXISTS eln_author_added AFTER INSERT ON personAppearance WHEN NEW.projectId='vGBvWfSZNELM' AND NEW.role='author' AND NEW.edition='eln-2027' BEGIN
 UPDATE featureI18n SET title=(SELECT title FROM featureComputedName n WHERE n.featureId=NEW.featureId AND n.locale=featureI18n.locale) WHERE featureId=NEW.featureId;
END;
CREATE TRIGGER IF NOT EXISTS eln_author_removed AFTER DELETE ON personAppearance WHEN OLD.projectId='vGBvWfSZNELM' AND OLD.role='author' AND OLD.edition='eln-2027' BEGIN
 UPDATE featureI18n SET title=(SELECT title FROM featureComputedName n WHERE n.featureId=OLD.featureId AND n.locale=featureI18n.locale) WHERE featureId=OLD.featureId;
END;
UPDATE featureI18n SET title=(SELECT title FROM featureComputedName n WHERE n.featureId=featureI18n.featureId AND n.locale=featureI18n.locale)
 WHERE featureId IN(SELECT fid FROM _elnCredit WHERE edition='eln-2027');
DROP TABLE _elnFields;
DROP TABLE _elnDefinition;
DROP TABLE _elnGenres;
DROP TABLE _elnChoices;
DROP TABLE _elnCredit;
DROP TABLE _elnCheck;
DROP TABLE _elnRetired;
DROP TABLE _elnLabel;
DROP TABLE _elnPrize;
DROP TABLE _elnBook;
DROP TABLE _elnRun;

-- These associations are private admin assets. They are never feature gallery publication grants.
CREATE TABLE IF NOT EXISTS personImage(
 projectId TEXT NOT NULL,personId TEXT NOT NULL,imageRevisionId TEXT NOT NULL REFERENCES imageRevision(id),
 source TEXT NOT NULL,PRIMARY KEY(projectId,personId,imageRevisionId),
 FOREIGN KEY(projectId,personId) REFERENCES person(projectId,id));
