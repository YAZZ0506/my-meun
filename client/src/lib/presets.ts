// 预设：场景、口味、锅具、菜系、调料组合和常用步骤。都只是「点一下就填好」，自己写的一样能用。
import type { IconKey } from '../art/icons.ts'
import type { Course, Ingredient } from '../../../shared/model.ts'
import { foodOf } from './foods.ts'

export interface TagPreset {
  name: string
  icon: IconKey
}
const tags = (text: string): TagPreset[] =>
  text
    .trim()
    .split(/\s+/)
    .map((pair) => {
      const [name, icon] = pair.split(':')
      return { name, icon: icon as IconKey }
    })

export const TAG_GROUPS: { key: string; label: string; hint: string; tags: TagPreset[] }[] = [
  {
    key: 'scene',
    label: '场景',
    hint: '什么时候吃',
    tags: tags(`早餐:sun 便当:bento 快手晚饭:flash 下饭菜:rice 周末大餐:cloche 请客:cheers 火锅:hotpot 烧烤:skewer 宵夜:moon 下午茶:tea
      一人食:noodle 减脂餐:salad 暖胃汤水:soup 夏天开胃:watermelon 冬天暖身:casserole 过节:lantern 纪念日:cake 野餐露营:basket 带去聚餐:box
      追剧零食:popcorn 清冰箱:fridge 备餐冷冻:snow 生病清淡:congee 小朋友来:icecream`),
  },
  {
    key: 'taste',
    label: '口味',
    hint: '什么味道',
    tags: tags(
      `清淡:leaf 咸鲜:soy 酸甜:tomato 麻辣:chili 香辣:sauce 酸辣:vinegar 蒜香:garlic 葱香:scallion 酱香:casserole 黑椒:pepper 孜然:spice 咖喱:curry 奶香:milk 甜口:honey 糟卤:wine`,
    ),
  },
  {
    key: 'tool',
    label: '用什么做',
    hint: '锅和电器',
    tags: tags(
      `炒锅:wok 平底锅:friedegg 一锅出:pot 电饭煲:ricecooker 空气炸锅:airfryer 烤箱:oven 高压锅:pressure 砂锅慢炖:casserole 蒸锅:steamer 微波炉:microwave 免开火:snow`,
    ),
  },
  {
    key: 'cuisine',
    label: '菜系',
    hint: '哪里的菜',
    tags: tags(
      `家常:home 川菜:chili 粤菜:steamer 江浙菜:crab 湘菜:sauce 东北菜:casserole 西北菜:lamb 北京菜:duck 闽台味:boba 港式:tea 日式:sushi 韩式:kimchi 泰式:shrimp 越南:noodle 意式:pasta 法式:bread 美式:burger 墨西哥:taco 印度:curry 地中海:salad`,
    ),
  },
]
export const SCENES = TAG_GROUPS[0].tags

const tagIcon = new Map(TAG_GROUPS.flatMap((g) => g.tags.map((t) => [t.name, t.icon] as const)))
const TAG_WORDS: [RegExp, IconKey][] = [
  [/快|分钟|懒/, 'flash'],
  [/便当|带饭/, 'bento'],
  [/早/, 'sun'],
  [/夜/, 'moon'],
  [/减|轻食|低脂|低卡/, 'salad'],
  [/汤/, 'soup'],
  [/甜|烘焙/, 'cake'],
  [/硬菜|大菜|宴/, 'cloche'],
  [/下饭/, 'rice'],
  [/辣/, 'chili'],
  [/素/, 'leafy'],
]
/** 自己写的标签也尽量配个图标，配不上就不显示 */
export function iconForTag(name: string): IconKey | undefined {
  return tagIcon.get(name) ?? TAG_WORDS.find(([re]) => re.test(name))?.[1] ?? foodOf(name)?.icon
}

export const COURSES: { key: Course; label: string; icon: IconKey }[] = [
  { key: 'meat', label: '荤菜', icon: 'pork' },
  { key: 'sea', label: '海鲜', icon: 'shrimp' },
  { key: 'veg', label: '素菜', icon: 'broccoli' },
  { key: 'cold', label: '凉菜小吃', icon: 'cucumber' },
  { key: 'soup', label: '汤羹', icon: 'soup' },
  { key: 'staple', label: '主食', icon: 'noodle' },
  { key: 'sweet', label: '甜品烘焙', icon: 'cake' },
  { key: 'drink', label: '饮品', icon: 'juice' },
]
export const courseInfo = (key: Course) => COURSES.find((c) => c.key === key)!

const COURSE_WORDS: [RegExp, Course][] = [
  [/奶茶|果茶|柠檬茶|咖啡|拿铁|奶昔|冰沙|果汁|特调|鸡尾酒|气泡|豆浆|热红酒|可可$/, 'drink'],
  [
    /蛋糕|饼干|曲奇|布丁|蛋挞|面包|吐司|慕斯|泡芙|司康|玛芬|布朗尼|冰淇淋|糖水|双皮奶|甜甜圈|松饼|华夫|提拉米苏|银耳|糕$|酥$|派$/,
    'sweet',
  ],
  [/沙拉|凉拌|拍黄瓜|泡菜|小吃|薯条|春卷|卤味|口水鸡|皮蛋豆腐|白切|凉菜|鸡爪|凤爪/, 'cold'],
  [/汤|羹|煲$|炖盅|火锅|麻辣烫|关东煮|寿喜|冒菜/, 'soup'],
  [
    /饭|面$|面条|拌面|炒面|汤面|意面|粥|粉$|米粉|河粉|米线|饺|馄饨|抄手|云吞|包子|馒头|花卷|饼$|披萨|汉堡|三明治|寿司|年糕|炒粉|凉皮|烧卖|生煎|小笼|卷饼|塔可|肉夹馍|疙瘩|千层面|乌冬|拉面/,
    'staple',
  ],
]
/** 从菜名和食材猜是哪一类；猜错了可以在菜谱里改 */
export function guessCourse(name: string, ingredients: { name: string }[] = []): Course {
  for (const [re, course] of COURSE_WORDS) if (re.test(name)) return course
  const aisles = [foodOf(name)?.aisle, ...ingredients.map((i) => foodOf(i.name)?.aisle)]
  if (aisles.includes('sea')) return 'sea'
  if (aisles.includes('meat')) return 'meat'
  if (aisles[0] === 'staple') return 'staple'
  if (aisles[0] === 'treat' || aisles[0] === 'fruit') return 'sweet'
  return 'veg'
}

const items = (text: string): Ingredient[] =>
  text.split('、').map((item) => {
    const [name, amount = ''] = item.trim().split('=')
    return { name, amount, group: '' }
  })

/** 组合：一次加一整套，量按两个人写的 */
export const BUNDLES: { name: string; icon: IconKey; hint: string; items: Ingredient[] }[] = [
  { name: '葱姜蒜', icon: 'scallion', hint: '起锅爆香', items: items('小葱=2 根、姜=3 片、蒜=3 瓣') },
  {
    name: '肉类腌料',
    icon: 'pork',
    hint: '嫩滑不柴',
    items: items('生抽=1 大勺、料酒=1 大勺、淀粉=1 小勺、白胡椒=少许、食用油=1 小勺'),
  },
  {
    name: '红烧',
    icon: 'casserole',
    hint: '肉、排骨、鱼都行',
    items: items('生抽=2 大勺、老抽=1 大勺、料酒=2 大勺、冰糖=20 克、八角=2 个、桂皮=1 小块、香叶=2 片、姜=4 片'),
  },
  {
    name: '糖醋汁',
    icon: 'vinegar',
    hint: '料酒1 生抽2 糖3 醋4 水5',
    items: items('料酒=1 大勺、生抽=2 大勺、糖=3 大勺、香醋=4 大勺、水=5 大勺'),
  },
  {
    name: '鱼香汁',
    icon: 'sauce',
    hint: '酸甜带辣',
    items: items('豆瓣酱=1 大勺、生抽=1 大勺、香醋=2 大勺、糖=1.5 大勺、淀粉=1 小勺、蒜=4 瓣、姜=3 片'),
  },
  {
    name: '宫保汁',
    icon: 'nut',
    hint: '鸡丁、虾球',
    items: items(
      '生抽=1 大勺、老抽=1 小勺、香醋=1.5 大勺、糖=1 大勺、淀粉=1 小勺、干辣椒=8 个、花椒=1 小把、花生=1 把',
    ),
  },
  {
    name: '麻婆底料',
    icon: 'chili',
    hint: '豆腐、茄子',
    items: items('豆瓣酱=1.5 大勺、豆豉=1 小勺、花椒=1 小把、生抽=1 小勺、淀粉=1 大勺、蒜=3 瓣'),
  },
  {
    name: '照烧汁',
    icon: 'honey',
    hint: '鸡腿、三文鱼',
    items: items('生抽=2 大勺、味淋=2 大勺、料酒=2 大勺、蜂蜜=1 大勺'),
  },
  {
    name: '凉拌汁',
    icon: 'cucumber',
    hint: '黄瓜、木耳、鸡丝',
    items: items('生抽=2 大勺、香醋=1 大勺、糖=1 小勺、蒜=3 瓣、辣椒油=1 大勺、香油=1 小勺'),
  },
  { name: '蒜蓉清炒', icon: 'garlic', hint: '绿叶菜', items: items('蒜=5 瓣、盐=适量、食用油=2 大勺、蚝油=1 小勺') },
  {
    name: '煎牛排',
    icon: 'beef',
    hint: '两块',
    items: items('黄油=20 克、蒜=4 瓣、迷迭香=2 枝、海盐=适量、黑胡椒=少许、橄榄油=1 大勺'),
  },
  {
    name: '火锅',
    icon: 'hotpot',
    hint: '两个人的量',
    items: items(
      '火锅底料=1 包、肥牛=300 克、羊肉卷=300 克、虾滑=1 盒、毛肚=200 克、豆腐=1 盒、金针菇=1 把、娃娃菜=1 棵、土豆=1 个、宽粉=1 包',
    ),
  },
  {
    name: '火锅蘸料',
    icon: 'sesame',
    hint: '麻酱碟',
    items: items('芝麻酱=3 大勺、腐乳=1 块、蚝油=1 大勺、香菜=1 小把、小葱=2 根、蒜=3 瓣、辣椒油=1 大勺'),
  },
  {
    name: '寿喜锅',
    icon: 'egg',
    hint: '甜咸口',
    items: items(
      '肥牛=400 克、豆腐=1 盒、香菇=5 朵、大葱=1 根、娃娃菜=1 棵、乌冬面=2 包、鸡蛋=2 个、生抽=4 大勺、味淋=4 大勺、糖=1.5 大勺',
    ),
  },
  {
    name: '烧烤',
    icon: 'skewer',
    hint: '后院开炉',
    items: items(
      '牛小排=1 磅、鸡翅=10 个、虾=1 磅、香肠=4 根、玉米=2 根、甜椒=2 个、蘑菇=8 朵、孜然=2 小勺、辣椒粉=2 小勺',
    ),
  },
  {
    name: '番茄意面',
    icon: 'pasta',
    hint: '两盘',
    items: items(
      '意面=200 克、番茄罐头=1 罐、牛肉末=250 克、洋葱=半个、蒜=3 瓣、橄榄油=2 大勺、罗勒=几片、帕玛森=1 小把',
    ),
  },
  {
    name: '日式咖喱',
    icon: 'curry',
    hint: '一锅吃两顿',
    items: items('咖喱块=半盒、鸡腿肉=500 克、土豆=2 个、胡萝卜=1 根、洋葱=1 个、水=600 毫升'),
  },
  {
    name: '沙拉',
    icon: 'salad',
    hint: '一大碗',
    items: items('生菜=1 棵、小番茄=10 颗、黄瓜=半根、牛油果=1 个、鸡蛋=2 个、橄榄油=2 大勺、柠檬=半个、黑胡椒=少许'),
  },
  {
    name: '炒饭',
    icon: 'rice',
    hint: '清冰箱',
    items: items('米饭=2 碗、鸡蛋=2 个、小葱=2 根、火腿=100 克、青豆=半杯、生抽=1 小勺、盐=适量'),
  },
  {
    name: '煲汤料',
    icon: 'soup',
    hint: '排骨或鸡',
    items: items('姜=4 片、红枣=6 颗、枸杞=1 小把、料酒=1 大勺、盐=适量'),
  },
  {
    name: '饺子馅',
    icon: 'dumpling',
    hint: '约 40 个',
    items: items(
      '饺子皮=1 包、猪肉末=1 磅、大白菜=半棵、小葱=4 根、姜=3 片、生抽=2 大勺、香油=1 大勺、白胡椒=少许、盐=适量',
    ),
  },
  {
    name: '早餐松饼',
    icon: 'cookie',
    hint: '6 小块',
    items: items('面粉=150 克、鸡蛋=1 个、牛奶=150 毫升、黄油=20 克、糖=2 大勺、泡打粉=1.5 小勺、枫糖浆=2 大勺'),
  },
  {
    name: '烘焙基础',
    icon: 'cake',
    hint: '饼干、小蛋糕',
    items: items('低筋面粉=200 克、黄油=100 克、细砂糖=80 克、鸡蛋=2 个、牛奶=60 毫升、泡打粉=1 小勺、香草精=1 小勺'),
  },
]

/** 步骤里常写的话，点一下就加一步 */
export const STEP_PHRASES = [
  '洗净切好备用',
  '加腌料抓匀，腌 15 分钟',
  '冷水下锅，焯水 3 分钟捞出',
  '热锅凉油，爆香葱姜蒜',
  '大火快炒 2 分钟',
  '煎 3 分钟，两面金黄',
  '倒入调好的料汁',
  '加热水没过食材',
  '小火炖 40 分钟',
  '大火收汁',
  '上汽后蒸 10 分钟',
  '烤箱 375°F 烤 20 分钟',
  '空气炸锅 180℃ 12 分钟，中途翻面',
  '加盐调味，撒葱花出锅',
]
