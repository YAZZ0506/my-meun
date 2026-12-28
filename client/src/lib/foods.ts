// 食材库：名字、英文名（去美国超市照着找）、图标、常用量。
// 写菜谱时点一下就加；买菜清单按这里的货架分组；没照片的菜靠它拼出封面。
import type { IconKey } from '../art/icons.ts'
import { AISLE_KEYS, type Aisle, type CustomFood } from '../../../shared/model.ts'

export { AISLE_KEYS, type Aisle }

export const AISLES = {
  veg: { label: '蔬菜', icon: 'leafy', units: ['个', '根', '把', '颗', '片', '克', '磅', '盒'] },
  fruit: { label: '水果坚果', icon: 'apple', units: ['个', '颗', '把', '盒', '克', '磅'] },
  meat: { label: '肉禽', icon: 'pork', units: ['克', '磅', '块', '只', '片', '根', '盒'] },
  sea: { label: '海鲜', icon: 'shrimp', units: ['只', '条', '块', '克', '磅', '盒'] },
  egg: { label: '蛋奶豆', icon: 'egg', units: ['个', '块', '克', '毫升', '杯', '盒', '片'] },
  staple: { label: '主食', icon: 'rice', units: ['克', '碗', '杯', '张', '片', '包', '个', '磅'] },
  sauce: { label: '调料', icon: 'soy', units: ['大勺', '小勺', '克', '毫升', '杯', '片', '个', '滴'] },
  treat: { label: '甜点饮料', icon: 'cake', units: ['克', '毫升', '杯', '罐', '瓶', '包', '块'] },
  other: { label: '其他', icon: 'box', units: ['个', '包', '盒', '瓶', '卷', '袋'] },
} as const satisfies Record<Aisle, { label: string; icon: IconKey; units: string[] }>

export interface Food {
  name: string
  en: string
  icon: IconKey
  aisle: Aisle
  /** 点一下就加时用的量 */
  amount: string
  aliases: string[]
}

// 每行：名字 | 英文 | 图标 | 默认用量 | 别名
const LIBRARY: Record<Aisle, string> = {
  veg: `
番茄|tomato|tomato|2 个|西红柿
小番茄|cherry tomatoes|tomato|10 颗|圣女果 樱桃番茄
土豆|potato|potato|2 个|马铃薯 洋芋
红薯|sweet potato|sweetpotato|1 个|地瓜 番薯 紫薯
胡萝卜|carrot|carrot|1 根|红萝卜
白萝卜|daikon radish|radish|半根|萝卜 大根
洋葱|onion|onion|1 个|紫洋葱 白洋葱
小葱|scallions|scallion|2 根|葱 香葱 葱花 青葱 葱段 葱末 葱丝
大葱|Chinese leek|scallion|1 根|京葱 葱白
蒜|garlic|garlic|3 瓣|大蒜 蒜瓣 蒜末 蒜蓉 蒜头 蒜泥 蒜片
姜|ginger|ginger|3 片|生姜 姜片 姜丝 老姜 嫩姜 姜末 姜蓉
红葱头|shallots|onion|2 个|干葱
小米辣|Thai chili|chili|2 个|小米椒 朝天椒 指天椒 红辣椒 辣椒 泡椒
青椒|green pepper|bellpepper|2 个|尖椒 杭椒 螺丝椒
甜椒|bell pepper|bellpepper|1 个|彩椒 红椒 黄椒 灯笼椒
墨西哥辣椒|jalapeño|chili|1 个|哈拉皮纽
黄瓜|cucumber|cucumber|1 根|青瓜 小黄瓜
西葫芦|zucchini|cucumber|1 根|节瓜 夏南瓜
茄子|eggplant|eggplant|2 根|长茄子 圆茄子
西兰花|broccoli|broccoli|1 棵|绿花菜
花菜|cauliflower|broccoli|半棵|菜花 花椰菜 有机花菜
青菜|bok choy|leafy|1 把|小白菜 上海青 油菜 小油菜 奶白菜 鸡毛菜 青江菜 时蔬
菜心|choy sum|leafy|1 把|广东菜心
芥蓝|Chinese broccoli (gai lan)|leafy|1 把|
菠菜|spinach|spinach|1 把|
生菜|lettuce|leafy|1 棵|罗马生菜 球生菜 沙拉菜
羽衣甘蓝|kale|spinach|1 把|
芝麻菜|arugula|spinach|1 把|火箭菜
空心菜|water spinach|spinach|1 把|通菜 蕹菜
豆苗|pea shoots|spinach|1 把|豌豆苗 豌豆尖
油麦菜|romaine (A-choy)|leafy|1 把|莜麦菜 A菜
茼蒿|chrysanthemum greens|spinach|1 把|
韭菜|Chinese chives|scallion|1 把|韭黄 蒜苗 蒜薹 青蒜
大白菜|napa cabbage|cabbage|半棵|白菜 娃娃菜 黄芽白
包菜|green cabbage|cabbage|半个|卷心菜 圆白菜 高丽菜 包心菜 紫甘蓝 甘蓝
抱子甘蓝|Brussels sprouts|cabbage|1 磅|孢子甘蓝
芦笋|asparagus|asparagus|1 把|
芹菜|celery|asparagus|2 根|西芹 香芹
玉米|corn|corn|1 根|玉米粒 甜玉米 玉米笋
青豆|green peas|peas|1 杯|豌豆 
毛豆|edamame|peas|200 克|
四季豆|green beans|beans|1 把|豆角 豇豆 扁豆 刀豆 长豆角
荷兰豆|snow peas|beans|1 把|甜豆 雪豆
豆芽|bean sprouts|sprouts|1 把|绿豆芽 黄豆芽
香菇|shiitake|mushroom|5 朵|冬菇 花菇 干香菇
蘑菇|mushrooms|mushroom|8 朵|口蘑 白蘑菇 褐菇 菌菇 杂菇 双孢菇
金针菇|enoki mushrooms|sprouts|1 把|
杏鲍菇|king oyster mushroom|mushroom|2 个|平菇 蟹味菇 白玉菇 秀珍菇
木耳|wood ear mushrooms|mushroom|1 把|黑木耳 云耳
银耳|snow fungus|cabbage|1 朵|白木耳
南瓜|kabocha squash|pumpkin|半个|贝贝南瓜 奶油南瓜
冬瓜|winter melon|winter|500 克|
丝瓜|loofah|cucumber|1 根|胜瓜
苦瓜|bitter melon|cucumber|1 根|凉瓜
莲藕|lotus root|lotus|1 节|藕 藕片
山药|Chinese yam|radish|1 根|淮山
芋头|taro|taro|2 个|香芋 小芋头
荸荠|water chestnuts|chestnut|6 颗|马蹄
竹笋|bamboo shoots|bamboo|1 个|笋 冬笋 春笋 笋片 笋干
莴笋|celtuce|asparagus|1 根|莴苣 青笋
香菜|cilantro|herb|1 小把|芫荽
薄荷|mint|herb|几片|薄荷叶
罗勒|basil|herb|几片|九层塔 罗勒叶
迷迭香|rosemary|herb|1 枝|
百里香|thyme|herb|几枝|
欧芹|parsley|herb|1 小把|法香 鼠尾草 莳萝 牛至
香茅|lemongrass|herb|1 根|柠檬草
海带|kelp|seaweed|1 片|昆布 海带结 海带丝
紫菜|nori|seaweed|1 片|海苔 海苔碎
裙带菜|wakame|seaweed|1 小把|海草
牛油果|avocado|avocado|1 个|鳄梨
甜菜根|beet|radish|1 个|
酸菜|pickled mustard greens|kimchi|200 克|雪菜 雪里蕻 酸豆角
榨菜|zha cai|kimchi|1 小包|萝卜干 梅干菜 梅菜 橄榄菜
泡菜|kimchi|kimchi|200 克|辣白菜 韩国泡菜
酸黄瓜|pickles|kimchi|2 根|腌黄瓜
橄榄|olives|grape|10 颗|黑橄榄`,
  fruit: `
柠檬|lemon|lemon|半个|柠檬汁 柠檬片
青柠|lime|lemon|1 个|青柠汁
苹果|apple|apple|1 个|
橙子|orange|orange|1 个|橘子 橙 柑橘 西柚 柚子
香蕉|banana|banana|1 根|
草莓|strawberries|berry|10 颗|树莓 覆盆子
蓝莓|blueberries|blueberry|1 小把|黑莓
芒果|mango|mango|1 个|木瓜
菠萝|pineapple|pineapple|1/4 个|凤梨
西瓜|watermelon|watermelon|1 块|
葡萄|grapes|grape|1 串|提子
桃子|peach|peach|1 个|黄桃 水蜜桃
梨|pear|apple|1 个|雪梨
樱桃|cherries|berry|1 把|车厘子
猕猴桃|kiwi|orange|1 个|奇异果
椰子|coconut|coconut|1 个|椰肉 椰丝
红枣|red dates|date|6 颗|大枣 枣 蜜枣
枸杞|goji berries|date|1 小把|枸杞子
桂圆|dried longan|date|10 颗|龙眼 荔枝
葡萄干|raisins|grape|1 小把|蔓越莓干 蔓越莓 提子干
花生|peanuts|nut|1 把|花生米 花生碎
核桃|walnuts|nut|1 把|核桃仁 山核桃 碧根果
杏仁|almonds|nut|1 把|腰果 开心果 松子 坚果
板栗|chestnuts|chestnut|10 颗|栗子
莲子|lotus seeds|nut|1 把|百合`,
  meat: `
五花肉|pork belly|pork|500 克|五花 三层肉
猪里脊|pork tenderloin|pork|300 克|里脊 里脊肉 小里脊 猪排 大排
梅花肉|pork shoulder (Boston butt)|pork|500 克|猪肩肉 梅肉 猪梅花 猪颈肉 猪腿肉 前腿肉
猪肉|pork|pork|300 克|瘦肉 肉丝 肉片 肉 肉丁
猪肉末|ground pork|mince|300 克|肉末 猪肉馅 肉馅 绞肉 肉糜 肉沫 猪绞肉
排骨|pork ribs|ribs|500 克|小排 肋排 猪排骨 猪小排 猪肋排 脊骨 筒骨 大骨
猪蹄|pig feet|pork|1 只|猪脚 猪手 猪肘 肘子 猪肚 猪肝
叉烧|char siu|pork|200 克|
腊肉|Chinese bacon|bacon|150 克|咸肉
腊肠|Chinese sausage|sausage|2 根|广式腊肠
培根|bacon|bacon|4 片|
火腿|ham|ham|100 克|金华火腿 火腿片 帕尔玛火腿
午餐肉|Spam|ham|1 罐|
香肠|sausages|sausage|3 根|热狗肠 德式香肠 烤肠 火腿肠 意式香肠
牛腩|beef brisket|beef|1 磅|
牛肉|beef|beef|300 克|牛里脊 牛柳 牛肉片 牛肉丝 牛肉粒 黄牛肉
牛排|steak (ribeye / strip)|beef|2 块|肋眼 西冷 菲力 眼肉
肥牛|shaved beef|bacon|300 克|肥牛卷 牛肉卷 肥牛片 雪花牛肉
牛小排|beef short ribs|ribs|1 磅|牛仔骨 牛肋条 牛肋骨
牛腱|beef shank|beef|1 磅|牛腱子 牛腱肉 牛筋
牛尾|oxtail|beef|1 磅|
牛肉末|ground beef|mince|1 磅|牛肉馅 牛绞肉
毛肚|beef tripe|squid|200 克|牛百叶 牛肚 百叶
羊肉|lamb|lamb|500 克|羊腿 羊腿肉 羊
羊排|lamb chops|lamb|4 根|羊蝎子
羊肉卷|shaved lamb|bacon|300 克|羊肉片
鸡腿|chicken drumsticks|chicken|4 只|琵琶腿 鸡小腿 手枪腿
鸡腿肉|chicken thighs|chicken|500 克|去骨鸡腿 鸡大腿 鸡腿排
鸡胸肉|chicken breast|chicken|2 块|鸡胸 鸡柳
鸡翅|chicken wings|wing|10 个|翅中 翅根 鸡翅中 鸡翅根 翅
整鸡|whole chicken|roast|1 只|三黄鸡 土鸡 老母鸡 童子鸡 烤鸡 鸡架
鸡肉|chicken|chicken|300 克|鸡块 鸡丁 鸡 鸡肉末 鸡丝
鸡爪|chicken feet|wing|10 只|凤爪
鸭肉|duck|duck|半只|鸭腿 鸭胸 鸭子 鸭 鸭血
烤鸭|roast duck|roast|半只|
火鸡|turkey|roast|1 只|火鸡肉 火鸡肉末
丸子|meatballs|balls|10 个|肉丸 牛肉丸 贡丸 狮子头`,
  sea: `
虾|shrimp|shrimp|1 磅|大虾 鲜虾 基围虾 明虾 虾尾 小龙虾 对虾
虾仁|peeled shrimp|shrimp|300 克|青虾仁 虾滑
三文鱼|salmon|salmon|2 块|鲑鱼 烟熏三文鱼 三文鱼排
鳕鱼|cod|fish|2 块|银鳕鱼 黑鳕鱼 鲽鱼
罗非鱼|tilapia|fish|2 片|
鲈鱼|sea bass (branzino)|fish|1 条|桂鱼 鳜鱼 多宝鱼 石斑鱼
带鱼|ribbonfish|fish|500 克|
龙利鱼|sole / flounder|fish|2 片|巴沙鱼 比目鱼
鱼片|fish fillet|fish|300 克|鱼柳 酸菜鱼片
鱼|whole fish|fish|1 条|草鱼 鲫鱼 黑鱼 黄鱼 鲳鱼 鲤鱼 黄花鱼 秋刀鱼 鳗鱼
金枪鱼|tuna|tuna|1 罐|金枪鱼罐头 吞拿鱼 沙丁鱼
螃蟹|crab|crab|2 只|大闸蟹 蟹 珍宝蟹 梭子蟹 蟹肉 帝王蟹 蟹黄 蟹粉
龙虾|lobster|crab|1 只|波士顿龙虾
蟹棒|imitation crab|salmon|6 根|蟹柳
扇贝|scallops|clam|8 个|带子 瑶柱 干贝
蛤蜊|clams|clam|1 磅|花甲 文蛤 蛤 花蛤 蛏子
青口|mussels|clam|1 磅|贻贝 淡菜
生蚝|oysters|clam|6 个|蚝 海蛎
鱿鱼|squid|squid|1 只|鱿鱼须 鱿鱼圈
章鱼|octopus|squid|200 克|八爪鱼 墨鱼
鱼丸|fish balls|balls|10 个|鱼豆腐 虾丸 鱼糕
虾皮|dried shrimp|shrimp|1 小把|虾米 开洋 海米 樱花虾
鱼子|fish roe|berry|1 大勺|飞鱼籽 鱼籽 三文鱼籽`,
  egg: `
鸡蛋|eggs|egg|2 个|蛋 蛋液 土鸡蛋 蛋黄 蛋清 蛋白 全蛋液
鹌鹑蛋|quail eggs|egg|10 个|
皮蛋|century eggs|egg|2 个|松花蛋
咸鸭蛋|salted duck eggs|egg|2 个|咸蛋黄 咸蛋 咸鸭蛋黄
牛奶|milk|milk|200 毫升|全脂牛奶 奶 鲜奶
淡奶油|heavy cream|cream|100 毫升|奶油 稀奶油 鲜奶油
黄油|butter|butter|20 克|无盐黄油 牛油
奶油奶酪|cream cheese|cheese|200 克|奶油芝士
马苏里拉|mozzarella|cheese|100 克|芝士碎 马苏里拉芝士 马苏里拉奶酪
芝士|cheddar cheese|cheese|2 片|切达 切达奶酪 芝士片 奶酪 起司 奶酪片
帕玛森|parmesan|cheese|1 小把|帕尔马干酪 帕玛森芝士 帕玛森奶酪
酸奶|yogurt|yogurt|1 杯|希腊酸奶
酸奶油|sour cream|cream|2 大勺|
椰奶|coconut milk|coconut|1 罐|椰浆 椰汁
燕麦奶|oat milk|milk|200 毫升|杏仁奶
炼乳|condensed milk|milk|1 大勺|炼奶 奶粉
豆腐|tofu|tofu|1 盒|嫩豆腐 老豆腐 北豆腐 南豆腐 内酯豆腐 冻豆腐
豆干|pressed tofu|tofu|4 块|香干 豆腐干
油豆腐|fried tofu puffs|tofu|10 个|豆泡 豆腐泡
腐竹|yuba (tofu skin)|noodle|2 根|豆皮 千张 豆腐皮 豆腐丝
豆浆|soy milk|milk|1 杯|
黄豆|soybeans|soybean|1 把|黑豆 纳豆
红豆|adzuki beans|soybean|1 杯|绿豆 赤小豆 芸豆
鹰嘴豆|chickpeas|soybean|1 罐|小扁豆 白芸豆`,
  staple: `
米饭|cooked rice|rice|2 碗|隔夜饭 剩饭 饭 白饭 剩米饭
大米|rice|rice|1.5 杯|米 泰国香米 寿司米
糯米|glutinous rice|rice|200 克|小米 糙米 黑米 杂粮 薏米
藜麦|quinoa|oats|半杯|
燕麦|oats|oats|50 克|燕麦片 麦片
面条|noodles|noodle|200 克|挂面 拉面 鲜面条 手擀面 面 细面 鸡蛋面 碱水面 刀削面
乌冬面|udon|noodle|2 包|乌冬 荞麦面
方便面|instant noodles|noodle|2 包|泡面
意面|spaghetti|pasta|200 克|意大利面 通心粉 千层面 意粉 天使面
米粉|rice noodles|noodle|200 克|米线 河粉 粿条 肠粉
粉丝|glass noodles|noodle|1 把|粉条 红薯粉 宽粉 粉皮 细粉
面粉|all-purpose flour|flour|200 克|中筋面粉 低筋面粉 高筋面粉 低粉 高粉 全麦粉
淀粉|cornstarch|flour|1 大勺|玉米淀粉 生粉 水淀粉 土豆淀粉 红薯淀粉 木薯淀粉
糯米粉|glutinous rice flour|flour|200 克|粘米粉
泡打粉|baking powder|flour|1 小勺|小苏打 酵母 干酵母
吐司|bread|bread|2 片|面包 吐司片 法棍 三明治面包 贝果
汉堡胚|burger buns|burger|2 个|汉堡面包
墨西哥饼|tortillas|tortilla|4 张|卷饼皮 春饼 烙饼 薄饼
手抓饼|scallion pancakes|tortilla|2 张|葱油饼 
馒头|steamed buns|bun|4 个|包子 花卷 
饺子皮|dumpling wrappers|dumpling|1 包|馄饨皮 春卷皮
饺子|dumplings|dumpling|20 个|水饺 锅贴 煎饺 速冻饺子
馄饨|wontons|dumpling|15 个|抄手 云吞
汤圆|tang yuan|balls|8 个|元宵 小圆子
年糕|rice cakes|ricecake|300 克|年糕片
披萨面团|pizza dough|pizza|1 个|披萨饼底
面包糠|panko|grain|1 杯|`,
  sauce: `
盐|salt|salt|适量|食盐 海盐 细盐
糖|sugar|sugar|1 小勺|白糖 白砂糖 细砂糖 砂糖 糖粉
冰糖|rock sugar|sugar|20 克|
红糖|brown sugar|sugar|2 大勺|黑糖 黄糖
生抽|light soy sauce|soy|1 大勺|酱油 蒸鱼豉油 味极鲜
老抽|dark soy sauce|soy|1 小勺|
蚝油|oyster sauce|sauce|1 大勺|
料酒|cooking wine|wine|1 大勺|黄酒 绍兴酒 花雕 米酒 清酒
香醋|Chinkiang vinegar|vinegar|1 大勺|陈醋 醋 黑醋 米醋 白醋 苹果醋
意大利黑醋|balsamic vinegar|vinegar|1 大勺|巴萨米克醋
食用油|cooking oil|oil|适量|油 植物油 菜籽油 花生油 玉米油 葵花籽油 色拉油
橄榄油|olive oil|oil|2 大勺|牛油果油 椰子油
香油|sesame oil|oil|1 小勺|芝麻油 麻油
辣椒油|chili oil|sauce|1 大勺|红油 油泼辣子 花椒油 藤椒油
豆瓣酱|doubanjiang|sauce|1 大勺|郫县豆瓣 郫县豆瓣酱
甜面酱|sweet bean sauce|sauce|1 大勺|黄豆酱 大酱 豆酱
豆豉|fermented black beans|sauce|1 大勺|豆豉酱
老干妈|Lao Gan Ma|sauce|1 大勺|辣酱 剁椒 剁辣椒 蒜蓉辣酱
韩式辣酱|gochujang|sauce|1 大勺|韩国辣酱 韩式辣椒酱
味噌|miso|sauce|1 大勺|味增
沙茶酱|sa cha sauce|sauce|1 大勺|XO酱
海鲜酱|hoisin sauce|sauce|1 大勺|柱侯酱
芝麻酱|sesame paste / tahini|sesame|2 大勺|麻酱
花生酱|peanut butter|sesame|1 大勺|
腐乳|fermented tofu|sauce|2 块|南乳
番茄酱|ketchup|ketchup|2 大勺|番茄沙司
番茄膏|tomato paste|ketchup|1 大勺|
番茄罐头|canned tomatoes|ketchup|1 罐|去皮番茄 番茄碎
意面酱|pasta sauce (marinara)|ketchup|半罐|青酱 番茄意面酱
蛋黄酱|mayonnaise|sauce|2 大勺|美乃滋 沙拉酱 千岛酱
芥末|mustard|spice|1 小勺|黄芥末 第戎芥末 芥末酱
是拉差|sriracha|ketchup|1 大勺|塔巴斯科 辣椒仔
烧烤酱|BBQ sauce|ketchup|3 大勺|BBQ酱 照烧汁 照烧酱 牧场酱
鱼露|fish sauce|soy|1 大勺|
味淋|mirin|wine|1 大勺|味醂
黑胡椒|black pepper|pepper|少许|黑胡椒碎 黑胡椒粉 现磨黑胡椒
白胡椒|white pepper|pepper|少许|胡椒粉 胡椒 白胡椒粉
花椒|Sichuan peppercorns|spice|1 小把|花椒粉 藤椒 麻椒
八角|star anise|star|2 个|大料
桂皮|cinnamon|spice|1 小块|肉桂 肉桂粉
香叶|bay leaves|leaf|2 片|月桂叶
草果|black cardamom|nut|1 个|丁香 小茴香 陈皮
干辣椒|dried chilies|chili|5 个|干红辣椒 辣椒段
辣椒粉|chili powder|spice|1 小勺|红椒粉 辣椒面 烟熏红椒粉
孜然|cumin|spice|1 小勺|孜然粉 孜然粒
五香粉|five-spice powder|spice|1 小勺|十三香 卤料包 炖肉料
咖喱块|Japanese curry roux|curry|半盒|咖喱粉 咖喱酱 咖喱
蒜粉|garlic powder|spice|1 小勺|洋葱粉 姜黄粉
意式香料|Italian seasoning|herb|1 小勺|混合香草 普罗旺斯香草
鸡精|chicken bouillon|spice|少许|味精 鸡粉 浓汤宝
高汤|broth / stock|soup|500 毫升|鸡汤 骨汤 鸡高汤 牛肉汤
火锅底料|hot pot base|hotpot|1 包|麻辣底料
蜂蜜|honey|honey|1 大勺|
枫糖浆|maple syrup|honey|1 大勺|
香草精|vanilla extract|spice|1 小勺|香草荚
白芝麻|sesame seeds|sesame|少许|芝麻 黑芝麻 熟芝麻
水|water|water|1 碗|清水 温水 热水 开水 冷水 凉水 冰水`,
  treat: `
巧克力|chocolate|chocolate|100 克|黑巧克力 巧克力豆
可可粉|cocoa powder|chocolate|2 大勺|抹茶粉 抹茶
咖啡|coffee|coffee|1 杯|浓缩咖啡 冷萃
茶叶|tea|tea|1 小把|红茶 绿茶 乌龙茶 茉莉花茶
可乐|cola|cola|1 罐|雪碧 汽水
啤酒|beer|beer|1 罐|
红酒|red wine|wine|1 杯|白葡萄酒 白兰地
气泡水|sparkling water|water|1 罐|苏打水
果汁|juice|juice|1 杯|橙汁 苹果汁
冰淇淋|ice cream|icecream|1 球|雪糕
饼干|cookies|cookie|1 包|消化饼干 奥利奥 手指饼干
棉花糖|marshmallows|sugar|1 小把|
吉利丁|gelatin|sugar|2 片|寒天 白凉粉
珍珠|boba pearls|boba|50 克|西米 芋圆
薯片|chips|popcorn|1 包|玉米片 爆米花`,
  other: `
厨房纸|paper towels|box|1 卷|
锡纸|foil|box|1 卷|铝箔
保鲜膜|plastic wrap|box|1 卷|保鲜袋
烘焙纸|parchment paper|box|1 卷|油纸
垃圾袋|trash bags|box|1 卷|
洗洁精|dish soap|water|1 瓶|`,
}

export const FOODS: Food[] = AISLE_KEYS.flatMap((aisle) =>
  LIBRARY[aisle]
    .trim()
    .split('\n')
    .map((row) => {
      const [name, en, icon, amount, aliases = ''] = row.split('|')
      return { name, en, icon: icon as IconKey, aisle, amount, aliases: aliases.split(' ').filter(Boolean) }
    }),
)

// 菜名里的词：「面」「汤」这类说明是什么菜；画成空的是「看着像食材其实不是」，比如鱼香肉丝里没有鱼
const DISH_WORDS: Record<string, IconKey[]> = {
  鱼香: [],
  水煮: [],
  口水: [],
  糖醋: [],
  糖色: [],
  油焖: [],
  油泼: [],
  盐焗: [],
  盐水: [],
  酱爆: [],
  清水: [],
  奶白: [],
  米其林: [],
  下饭: [],
  早餐: [],
  饭团: ['rice'],
  火锅: ['hotpot'],
  麻辣烫: ['hotpot'],
  冒菜: ['hotpot'],
  串串: ['skewer'],
  关东煮: ['radish', 'egg', 'tofu'],
  烤串: ['skewer'],
  羊肉串: ['skewer'],
  牛肉串: ['skewer'],
  烧烤: ['skewer'],
  蛋糕: ['cake'],
  芝士蛋糕: ['cake'],
  慕斯: ['cake'],
  提拉米苏: ['cake'],
  泡芙: ['cookie'],
  蛋挞: ['pudding'],
  布丁: ['pudding'],
  双皮奶: ['pudding'],
  豆花: ['tofu'],
  曲奇: ['cookie'],
  司康: ['cookie'],
  玛芬: ['cake'],
  布朗尼: ['chocolate'],
  甜甜圈: ['cookie'],
  华夫饼: ['cookie'],
  松饼: ['cookie', 'honey'],
  可颂: ['bread'],
  奶茶: ['boba'],
  珍珠奶茶: ['boba'],
  拿铁: ['coffee'],
  柠檬茶: ['tea', 'lemon'],
  果茶: ['juice'],
  茶: ['tea'],
  奶昔: ['juice'],
  冰沙: ['juice'],
  鸡尾酒: ['juice'],
  披萨: ['pizza'],
  比萨: ['pizza'],
  汉堡: ['burger'],
  寿司: ['sushi'],
  手卷: ['sushi'],
  刺身: ['salmon'],
  沙拉: ['salad'],
  塔可: ['taco'],
  卷饼: ['taco'],
  三明治: ['bread', 'ham'],
  咖喱: ['curry'],
  粥: ['congee'],
  泡饭: ['congee'],
  盖饭: ['rice'],
  盖浇饭: ['rice'],
  焖饭: ['rice'],
  拌饭: ['rice'],
  炒饭: ['rice', 'egg'],
  煲仔饭: ['casserole'],
  便当: ['bento'],
  饼: ['tortilla'],
  煎饼: ['tortilla'],
  烧卖: ['steamer'],
  小笼包: ['steamer'],
  生煎: ['bun'],
  点心: ['steamer'],
  肠粉: ['noodle'],
  凉皮: ['noodle'],
  凉面: ['noodle'],
  粉蒸肉: ['pork', 'steamer'],
  荷包蛋: ['friedegg'],
  煎蛋: ['friedegg'],
  太阳蛋: ['friedegg'],
  蛋饼: ['friedegg'],
  厚蛋烧: ['friedegg'],
  班尼迪克: ['friedegg', 'bread'],
  地三鲜: ['eggplant', 'potato', 'bellpepper'],
  罗宋汤: ['tomato', 'beef', 'potato'],
  冬阴功: ['shrimp', 'chili', 'lemon'],
  寿喜: ['beef', 'mushroom', 'egg'],
  大盘鸡: ['chicken', 'potato', 'bellpepper'],
  蚂蚁上树: ['noodle', 'mince'],
  麻婆豆腐: ['tofu', 'mince', 'chili'],
  佛跳墙: ['casserole'],
  回锅肉: ['pork', 'bellpepper'],
  夫妻肺片: ['beef', 'chili'],
  三杯鸡: ['chicken', 'herb'],
  水煮肉片: ['beef', 'chili'],
  木须肉: ['pork', 'egg', 'mushroom'],
  锅包肉: ['pork'],
  咕咾肉: ['pork', 'pineapple'],
  古老肉: ['pork', 'pineapple'],
  腌笃鲜: ['bamboo', 'ham'],
  部队锅: ['hotpot', 'ham'],
  石锅拌饭: ['casserole', 'friedegg'],
  可乐饼: ['potato'],
  宫保: ['nut', 'chili'],
  宫保鸡丁: ['chicken', 'nut', 'chili'],
  宫保虾球: ['shrimp', 'nut', 'chili'],
  辣子鸡: ['chicken', 'chili'],
  黄焖鸡: ['chicken', 'mushroom', 'bellpepper'],
  啤酒鸭: ['duck', 'beer'],
  剁椒鱼头: ['fish', 'chili'],
  酸菜鱼: ['fish', 'kimchi'],
  水煮鱼: ['fish', 'chili'],
  葱油: ['scallion'],
  天妇罗: ['shrimp'],
  炸鸡: ['chicken'],
  春卷: ['taco'],
  肉夹馍: ['burger', 'pork'],
  臭豆腐: ['tofu'],
  薯条: ['potato'],
  土豆泥: ['potato', 'butter'],
  牛轧糖: ['sugar'],
}

const byKey = new Map<string, Food>()
for (const food of FOODS) for (const key of [food.name, ...food.aliases]) if (!byKey.has(key)) byKey.set(key, food)
const englishKeys = FOODS.map((food) => ({ key: food.en.toLowerCase().replace(/\s*[(/].*$/, ''), food })).sort(
  (a, b) => b.key.length - a.key.length,
)
const longest = Math.max(...[...byKey.keys(), ...Object.keys(DISH_WORDS)].map((k) => k.length))

/** 从左到右、每个位置取最长的词。「番茄炒蛋」→ 番茄、鸡蛋 */
function scan(text: string): { food?: Food; icons: readonly IconKey[] }[] {
  const found: { food?: Food; icons: readonly IconKey[] }[] = []
  for (let i = 0; i < text.length;) {
    let step = 1
    for (let len = Math.min(longest, text.length - i); len > 0; len--) {
      const word = text.slice(i, i + len)
      const icons = DISH_WORDS[word]
      const food = icons ? undefined : byKey.get(word)
      if (icons || food) {
        found.push({ food, icons: icons ?? [food!.icon] })
        step = len
        break
      }
    }
    i += step
  }
  return found
}

const cache = new Map<string, Food | undefined>()
/** 认出一种食材。「土猪五花肉」这种带修饰的也认得，认不出返回 undefined */
export function foodOf(raw: string): Food | undefined {
  const name = raw.trim()
  if (cache.has(name)) return cache.get(name)
  let food = byKey.get(name)
  if (!food && /[a-z]/i.test(name)) {
    const lower = name.toLowerCase()
    food = englishKeys.find(({ key }) => lower.includes(key) || lower.includes(key.replace(/s$/, '')))?.food
  }
  if (!food) {
    // 中文的中心词在后面：「番茄牛腩」多半是牛腩，「小青菜」是青菜
    const hits = scan(name).filter((h) => h.food)
    food = hits.at(-1)?.food
  }
  if (cache.size > 2000) cache.clear()
  cache.set(name, food)
  return food
}

/** 一句话里提到的食材 */
export const foodsIn = (text: string) => new Set(scan(text).flatMap((hit) => hit.food ?? []))

export const iconFor = (name: string, custom?: CustomFood): IconKey =>
  foodOf(name)?.icon ?? (custom ? AISLES[custom.aisle].icon : 'plate')
export const aisleOf = (name: string): Aisle => foodOf(name)?.aisle ?? 'other'
/** 加食材时给的单位：默认用量里的单位排第一 */
export function unitsFor(name: string, custom?: CustomFood): string[] {
  const food = custom ?? foodOf(name)
  const own = food?.amount.replace(/^[\d./半几½¼¾⅓⅔\s]+/, '').trim()
  return [...new Set([...(own && !/适量|少许/.test(own) ? [own] : []), ...AISLES[food?.aisle ?? 'other'].units])]
}

/** 配料只是提味的：画封面时排在主料后面 */
const AROMATIC = new Set<IconKey>(['garlic', 'ginger', 'scallion', 'chili', 'herb', 'leaf', 'star', 'water'])

/** 一道菜用哪几个图标代表：先看菜名，再从食材里补主料，最多三个 */
export function dishIcons(name: string, ingredients: { name: string }[] = [], max = 3): IconKey[] {
  const main: IconKey[] = []
  const side: IconKey[] = []
  const add = (hit: { food?: Food; icons: readonly IconKey[] }, fromName: boolean) => {
    for (const icon of hit.icons) {
      const minor = hit.food?.aisle === 'sauce' || AROMATIC.has(icon)
      const list = minor ? side : main
      if (!main.includes(icon) && !side.includes(icon) && (!minor || fromName)) list.push(icon)
    }
  }
  for (const hit of scan(name)) add(hit, true)
  if (main.length < 2)
    for (const { name: item } of ingredients) {
      const food = foodOf(item)
      if (food && main.length < max) add({ food, icons: [food.icon] }, false)
    }
  return [...main, ...side].slice(0, max)
}
