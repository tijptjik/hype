import { simplifiedChinese, traditionalChinese } from '../addresses/chinese'
import { partNumberLabel } from './partNumber'
import { canonicalFacilityLabel } from './facilityLabels'

type Translation = readonly [traditional: string, simplified: string]

// Fixed generic labels only. Preserve tenant names, destinations and identifiers.
const terms = new Map<string, Translation>()
const entries: readonly (readonly [string, string, string])[] = [
  ['Common corridor and entrance recesses', '公用走廊及入口凹位', '公共走廊及入口凹位'],
  ['Service and corridor wall returns', '設備及走廊回折牆', '设备及走廊回折墙'],
  ['WC approach', '通往洗手間的通道', '通往卫生间的通道'],
  ['Stair and landing', '樓梯及梯台', '楼梯及休息平台'],
  ['Stair and half landing', '樓梯及中間梯台', '楼梯及中间平台'],
  [
    'Common rear stair and half landing',
    '後方公用樓梯及中間梯台',
    '后部公共楼梯及中间平台',
  ],
  ['Common rear landing and passage', '後方公用梯台及通道', '后部公共休息平台及通道'],
  ['Common front landing', '前方公用梯台', '前部公共休息平台'],
  ['Main stair', '主樓梯', '主楼梯'],
  ['Frontage projection', '外牆突出部分', '外墙突出部分'],
  ['Perimeter and partition walls', '外圍牆及間隔牆', '外围墙及隔墙'],
  ['Ramp up', '上行斜道', '上行坡道'],
  ['Street canopy', '臨街簷篷', '临街雨篷'],
  ['Roof stair and landing', '天台樓梯及梯台', '屋顶楼梯及休息平台'],
  ['Ground floor/Ground floor level', '地下', '地面层'],
  ['Shop', '商舖', '商铺'],
  ['Ground-floor shop', '地下商舖', '底层商铺'],
  ['Office', '辦公室', '办公室'],
  ['Water tank/Tank', '水缸', '水箱'],
  ['Pipe duct', '管道槽', '管道井'],
  ['Yard', '庭院', '庭院'],
  ['Lift waiting area', '候梯區', '候梯区'],
  ['Lift motor room/Lift machine room', '升降機機房', '电梯机房'],
  ['Mini bank', '小型銀行', '小型银行'],
  ['Vertical lifting platform', '垂直升降台', '垂直升降平台'],
  ["Fireman's lift/Fireman lift/Fireman's elevator", '消防員升降機', '消防电梯'],
  ['Link bridge/Linkbridge/Footbridge', '行人天橋', '人行天桥'],
  ['Passage WC', '通道洗手間', '通道卫生间'],
  ['Female lavatory/F. toilet/Public toilet (F)/Female WC', '女洗手間', '女洗手间'],
  ['Male lavatory/M. toilet/Public toilet (M)/Male WC', '男洗手間', '男洗手间'],
  [
    'Disable lavatory/Public accessible toilet/Public disabled toilet',
    '暢通易達洗手間',
    '无障碍卫生间',
  ],
  ['Atrium', '中庭', '中庭'],
  ['Pump room', '泵房', '泵房'],
  ['Mezzanine', '閣樓', '夹层'],
  ['Lift machine room roof', '升降機機房屋頂', '电梯机房屋顶'],
  ['Recessed roof', '內凹屋頂', '内凹屋顶'],
  ['Tank roof', '水缸頂', '水箱顶'],
  ['Access hatch', '檢修口', '检修口'],
  ['Roof access hatch', '天台檢修口', '屋顶检修口'],
  ['Open light well', '露天天井', '露天采光井'],
  ['Stair to cockloft', '通往閣樓的樓梯', '通往阁楼的楼梯'],
  ['Shop stair to cockloft', '通往閣樓的商舖樓梯', '通往阁楼的商铺楼梯'],
  ['Entrance stair', '入口樓梯', '入口楼梯'],
  ['Shop stair', '商舖樓梯', '商铺楼梯'],
  ['Light well between Flats E and F', 'E室與F室之間的天井', 'E室与F室之间的采光井'],
  ['Light well beside Flats A and B', 'A室及B室旁的天井', 'A室和B室旁的采光井'],
  ['Recessed flat roof beside Flat B', 'B室旁的內凹平台', 'B室旁的内凹平台'],
  [
    'Entrance lobby to Flats B and C',
    '通往B室及C室的入口大堂',
    '通往B室和C室的入口大厅',
  ],
  ['Balcony', '露台', '阳台'],
  ['Flat', '單位', '单元'],
  ['Kitchen', '廚房', '厨房'],
  ['Elevator/Lift/Passenger lift', '升降機', '电梯'],
  ['Exhibition site', '展覽場地', '展览场地'],
  ['Male toilet/Lavatory (Male)', '男洗手間', '男洗手间'],
  ['Female toilet/Lavatory (Female)', '女洗手間', '女洗手间'],
  [
    'Accessible toilet/Disable toilet/Disabled toilet',
    '暢通易達洗手間',
    '无障碍卫生间',
  ],
  ['Baby changing/Baby changing room', '嬰兒護理室', '婴儿护理室'],
  ['Baby care room', '育嬰室', '育婴室'],
  ['Escalator', '扶手電梯', '自动扶梯'],
  ['Information', '詢問處', '问询处'],
  ["Mother's room", '母嬰室', '母婴室'],
  ['Wheelchair assist', '輪椅協助服務', '轮椅协助服务'],
  ['Reception desk', '接待處', '接待处'],
  ['Defibrillator', '除顫器', '除颤器'],
  ['Moving walkway', '自動行人道', '自动人行道'],
  ['Parking', '停車場', '停车场'],
  ['Toilet/Lavatory/WC', '洗手間', '卫生间'],
  ['Unisex toilet/Lavatory (Female & Male)', '不分性別洗手間', '通用卫生间'],
  ['Telephone', '電話', '电话'],
  ['SOS Intercom', '緊急對講機', '紧急对讲机'],
  ['Check-in point', '登記處', '登记处'],
  ['ATM', '自動櫃員機', '自动取款机'],
  ['Bank', '銀行', '银行'],
  ['Children’s play area', '兒童遊樂區', '儿童游乐区'],
  ['Drinking fountain', '飲水機', '饮水机'],
  ['Playing area', '遊樂區', '游乐区'],
  ['First aid', '急救站', '急救站'],
  ['Food service', '餐飲服務', '餐饮服务'],
  ['Guest services', '賓客服務', '宾客服务'],
  ['Lobby', '大堂', '大堂'],
  ['Mailbox', '郵箱', '邮箱'],
  ['EV parking', '電動車泊位', '电动车停车位'],
  ['Motorcycle parking', '電單車泊位', '摩托车停车位'],
  ['Payphone', '收費電話', '付费电话'],
  ['Photo booth', '自助照相亭', '自助照相亭'],
  ['Police', '警務處', '警务处'],
  ['Public library', '公共圖書館', '公共图书馆'],
  ['Light rail platform', '輕鐵月台', '轻轨站台'],
  ['Room', '房間', '房间'],
  ['Seating', '座位區', '座位区'],
  ['Security', '保安', '安保'],
  ['Shower', '淋浴間', '淋浴间'],
  ['Swimming pool', '泳池', '泳池'],
  ['Taxi', '的士站', '出租车站'],
  ['Corridor', '走廊', '走廊'],
  ['Walkway', '行人通道', '人行通道'],
  ['Platform', '月台', '站台'],
  ['Ramp', '斜道', '坡道'],
  ['Stairs/Staircase', '樓梯', '楼梯'],
  ['Steps', '梯級', '台阶'],
  ['Vending machine', '自動售賣機', '自动售货机'],
  ['Police sign-in box', '警察簽到簿箱', '警察签到箱'],
  ['Ticket machine/Ticket issuing machine', '售票機', '售票机'],
  ['Helpline', '求助熱線', '求助热线'],
  ['Toilet (type unspecified)', '洗手間（類型未明）', '卫生间（类型不明）'],
  ['Customer service centre', '客務中心', '客服中心'],
  ['Void', '中空位置', '中空区域'],
  ['Retail', '零售空間', '零售空间'],
  ['Roof', '天台', '屋顶'],
  ['Canopy', '簷篷', '雨篷'],
  ['Utility', '公用設施空間', '公用设施空间'],
  ['Structure', '結構部分', '结构部分'],
  ['Unknown', '未知', '未知'],
  ['Railway track', '鐵路路軌', '铁路轨道'],
  ['Smoke lobby', '防煙間', '防烟前室'],
  ['Stairlift', '輪椅升降台', '楼梯升降平台'],
  ['Unit', '單位', '单元'],
  ['Lift lobby/Lift hall', '升降機大堂', '电梯厅'],
  ['Entrance foyer/Entrance hall/Entrance lobby', '入口大堂', '入口大厅'],
  ['Common stair', '公用樓梯', '公共楼梯'],
  ['Common corridor', '公用走廊', '公共走廊'],
  ['Passage', '通道', '通道'],
  ['Bathroom', '浴室', '浴室'],
  ['Bedroom', '睡房', '卧室'],
  ['Living and dining room', '客飯廳', '客餐厅'],
  ['Domestic area/Domestic living space', '住宅空間', '居住空间'],
  ['Domestic tenement', '住宅單位', '住宅单元'],
  ['Light well', '天井', '采光井'],
  ['Well', '井道', '井道'],
  ['Flat roof', '平台', '平台'],
  ['Recessed flat roof', '內凹平台', '内凹平台'],
  [
    'Accessible lift/Assessible lift/Disabled lift/Disable lift/Disabled passenger lift',
    '無障礙升降機',
    '无障碍电梯',
  ],
  ['Parking space (General)', '普通車位', '普通车位'],
  ['Concourse', '大堂', '大厅'],
  [
    'Common stair and landings/Common stair and landing',
    '公用樓梯及梯台',
    '公共楼梯及休息平台',
  ],
  ['Common stair and half landing', '公用樓梯及中間梯台', '公共楼梯及中间平台'],
  ['Unclassified interstitial area', '未分類間隙空間', '未分类间隙空间'],
  [
    'Unclassified space — review required',
    '未分類空間（待審核）',
    '未分类空间（待审核）',
  ],
  ['Paid area', '已付車費區', '付费区'],
  ['Unpaid area', '未付車費區', '非付费区'],
  ['Entrance', '入口', '入口'],
  ['Exit', '出口', '出口'],
  ['Exit gate', '出閘機', '出站闸机'],
  ['Entry gate', '入閘機', '进站闸机'],
  ['Landing/Stair landing', '樓梯平台', '楼梯平台'],
  ['Light duct', '採光槽', '采光槽'],
  ['Railway station', '鐵路車站', '铁路车站'],
  ['Cockloft', '閣樓', '阁楼'],
  ['Covered walkway', '有蓋行人通道', '有顶人行通道'],
  ['Driveway', '行車道', '车道'],
  ['Electrical cable duct', '電纜槽', '电缆槽'],
  ['Electrical and telephone cable duct', '電纜及電話線槽', '电缆及电话线槽'],
  ['Hose reel recess', '消防喉轆凹位', '消防软管卷盘凹位'],
  ['Planter', '花槽', '花池'],
  ['Inaccessible space', '不可進入空間', '无法进入的空间'],
  ['Service corridor', '服務走廊', '服务走廊'],
  ['Service recess', '服務設施凹位', '服务设施凹位'],
  ['Stair lobby', '樓梯大堂', '楼梯厅'],
]
for (const [aliases, traditional, simplified] of entries)
  for (const alias of aliases.split('/'))
    terms.set(alias.toLowerCase(), [traditional, simplified])

/** Translate a fixed facility label or a qualified room within a flat.
 * @param label English display label. @returns Both scripts for recognized parts only.
 */
export function buildingPartTranslation(label: string): Translation | undefined {
  const text = label.trim()
  const term = terms.get(canonicalFacilityLabel(text).toLowerCase())
  if (term) return term
  const separator = text.lastIndexOf(' · ')
  if (separator > 0) {
    const suffix = buildingPartTranslation(text.slice(separator + 3))
    if (!suffix) return
    const prefix = text.slice(0, separator)
    const owner = buildingPartTranslation(prefix) ?? [prefix, prefix]
    return [owner[0] + ' · ' + suffix[0], owner[1] + ' · ' + suffix[1]]
  }
  if (/^G\/F$/i.test(text)) return ['地下', '地面层']
  const floor = /^(\d+)\/F$/i.exec(text)
  if (floor) return [floor[1] + '樓', floor[1] + '层']
  const numberedPremises = /^(?:No\. )?(\d+[a-z]?) (.+)$/i.exec(text)
  if (numberedPremises) {
    const room = buildingPartTranslation(numberedPremises[2])
    if (room)
      return [
        numberedPremises[1] + '號 · ' + room[0],
        numberedPremises[1] + '号 · ' + room[1],
      ]
  }
  const flat = /^flat ([a-z]|[0-9]+[a-z]?)(?: (.+))?$/i.exec(text)
  if (flat) {
    const id = flat[1].toUpperCase() + '室'
    if (!flat[2]) return [id, id]
    const room = buildingPartTranslation(flat[2])
    if (room) return [id + ' · ' + room[0], id + ' · ' + room[1]]
  }
  const numbered = /^(.+?) (\([\d–—-]+\)|[a-z]|\d+[a-z]?)$/i.exec(text)
  if (numbered) {
    const base = buildingPartTranslation(numbered[1])
    if (base) return [base[0] + ' ' + numbered[2], base[1] + ' ' + numbered[2]]
  }
  const positions: Record<string, Translation> = {
    north: ['北側', '北侧'],
    south: ['南側', '南侧'],
    lower: ['下層', '下层'],
    east: ['東側', '东侧'],
    west: ['西側', '西侧'],
    front: ['前方', '前部'],
    rear: ['後方', '后部'],
    side: ['側面', '侧面'],
    left: ['左側', '左侧'],
    right: ['右側', '右侧'],
    upper: ['上層', '上层'],
    inner: ['內側', '内侧'],
    common: ['公用', '公共'],
    central: ['中央', '中央'],
  }
  const [position, ...rest] = text.split(/\s+/)
  const direction = Object.hasOwn(positions, position.toLowerCase())
    ? positions[position.toLowerCase()]
    : undefined
  if (direction && rest.length) {
    const room = buildingPartTranslation(rest.join(' '))
    if (room) return [direction[0] + room[0], direction[1] + room[1]]
  }
}

/** Fill absent Chinese names for known English building parts.
 * @param names Authored names, keyed by language tag. @returns Names with missing fixed translations.
 */
export function completeBuildingPartNames(
  names: Record<string, string>,
): Record<string, string> {
  const translated = buildingPartTranslation(names.en ?? '')
  const tags = ['zh-Hant', 'zh-Hans'].map(
    tag =>
      Object.keys(names).find(key => key.toLowerCase() === tag.toLowerCase()) ?? tag,
  )
  const result = { ...names }
  for (const [index, key] of tags.entries()) {
    if (names[key]?.trim()) continue
    const other = names[tags[1 - index]]?.trim()
    // Keep any specific authored detail when deriving the missing script.
    if (other && /\p{Script=Han}/u.test(other) && other !== translated?.[1 - index])
      result[key] = index === 0 ? traditionalChinese(other) : simplifiedChinese(other)
    else if (translated) result[key] = translated[index]
  }
  return Object.fromEntries(
    Object.entries(result).map(([tag, name]) => [tag, partNumberLabel(name)]),
  )
}
