import { describe, expect, it } from 'vitest'
import { inPounds, scaleAmount, splitAmount, splitIngredients, sumAmounts } from './amounts'
import { parseIngredients, parseRecipeText, splitSteps } from './recipeText'

describe('拆食材和用量', () => {
  it.each([
    ['番茄 2 个', '番茄', '2 个'],
    ['番茄2个', '番茄', '2 个'],
    ['五花肉500g', '五花肉', '500g'],
    ['五花肉 500 克', '五花肉', '500 克'],
    ['2个番茄', '番茄', '2 个'],
    ['一勺半生抽', '生抽', '一勺半'],
    ['生抽一勺半', '生抽', '一勺半'],
    ['少许盐', '盐', '少许'],
    ['盐 适量', '盐', '适量'],
    ['鸡蛋：3个（常温）', '鸡蛋', '3 个（常温）'],
    ['小葱 2 根，切葱花', '小葱', '2 根，切葱花'],
    ['✅ 蒜 3-4 瓣', '蒜', '3-4 瓣'],
    ['牛奶 1/2 杯', '牛奶', '1/2 杯'],
    ['八角 2个', '八角', '2 个'],
    ['八角', '八角', ''],
    ['三文鱼', '三文鱼', ''],
    ['十三香 1小勺', '十三香', '1 小勺'],
    ['1.5 杯大米', '大米', '1.5 杯'],
    ['1. 鸡蛋 2 个', '鸡蛋', '2 个'],
    ['2 tbsp soy sauce', 'soy sauce', '2 tbsp'],
    ['3 large eggs', 'eggs', '3 large'],
    ['1 lb ground beef', 'ground beef', '1 lb'],
    ['鸡蛋 3', '鸡蛋', '3'],
  ])('%s', (line, name, amount) => {
    expect(splitAmount(line)).toEqual({ name, amount })
  })

  it('一行写了好几样时分开，补充说明不拆', () => {
    const names = (s: string) => splitIngredients(s).map((i) => `${i.name}|${i.amount}`)
    expect(names('番茄 2 个、鸡蛋 3 个')).toEqual(['番茄|2 个', '鸡蛋|3 个'])
    expect(names('番茄2个，鸡蛋3个，盐少许')).toEqual(['番茄|2 个', '鸡蛋|3 个', '盐|少许'])
    expect(names('番茄2个 鸡蛋 3 个 盐少许')).toEqual(['番茄|2 个', '鸡蛋|3 个', '盐|少许'])
    expect(names('盐、糖、生抽各1勺')).toEqual(['盐|1 勺', '糖|1 勺', '生抽|1 勺'])
    expect(names('鸡蛋 3 个，打散')).toEqual(['鸡蛋|3 个，打散'])
    expect(names('盐、黑胡椒')).toEqual(['盐|', '黑胡椒|'])
  })

  it('小标题变成分组', () => {
    expect(parseIngredients('鸡腿 2 只\n腌料：生抽 1 勺、料酒 1 勺\n葱 1 根\n食材\n土豆 1 个')).toEqual([
      { name: '鸡腿', amount: '2 只', group: '' },
      { name: '生抽', amount: '1 勺', group: '腌料' },
      { name: '料酒', amount: '1 勺', group: '腌料' },
      { name: '葱', amount: '1 根', group: '腌料' },
      { name: '土豆', amount: '1 个', group: '' },
    ])
  })
})

describe('按人数换算', () => {
  it.each([
    ['2 个', 2, '4 个'],
    ['1 个', 0.5, '½ 个'],
    ['半根', 2, '1 根'],
    ['半根', 1.5, '¾ 根'],
    ['两勺', 2, '4 勺'],
    ['一勺半', 2, '3 勺'],
    ['500 克', 1.5, '750 克'],
    ['25 克', 1.5, '38 克'],
    ['500g', 2, '1000g'],
    ['1.5 磅', 2, '3 磅'],
    ['3-4 瓣', 2, '6-8 瓣'],
    ['1/2 茶匙', 2, '1 茶匙'],
    ['1 个', 1.5, '1½ 个'],
    ['2 根，切 3 段', 2, '4 根，切 3 段'],
    ['3 个（约 180 克）', 2, '6 个（约 360 克）'],
    ['适量', 3, '适量'],
    ['几片', 2, '几片'],
    ['少许', 2, '少许'],
    ['2 个', 1, '2 个'],
  ])('%s × %s', (amount, factor, result) => {
    expect(scaleAmount(amount, factor)).toBe(result)
  })

  it.each([
    [['2 个', '3 个'], '5 个'],
    [['2 根', '半根'], '2½ 根'],
    [['500 克', '300 克'], '800 克'],
    [['一勺半', '1 勺'], '2½ 勺'],
    [['3 瓣', '1 头'], '3 瓣 + 1 头'],
    [['适量', '2 大勺', '少许'], '2 大勺'],
    [['适量', '适量'], '适量'],
    [['', '1 盒'], '1 盒'],
    [['3-4 瓣', '2 瓣'], '2 瓣 + 3-4 瓣'],
    [[], ''],
  ])('买菜合并 %j → %s', (amounts, total) => {
    expect(sumAmounts(amounts)).toBe(total)
  })

  it('买菜时换算成磅', () => {
    expect(inPounds('500 克')).toBe('1.1 磅')
    expect(inPounds('1 斤')).toBe('1.1 磅')
    expect(inPounds('20 克')).toBeNull()
    expect(inPounds('1 磅')).toBeNull()
  })
})

describe('拆步骤', () => {
  it('去掉各种编号，续行并到同一步', () => {
    expect(splitSteps('1. 番茄切块\n2. 鸡蛋打散\n加一点盐\n3. 下锅')).toEqual([
      '番茄切块',
      '鸡蛋打散\n加一点盐',
      '下锅',
    ])
    expect(splitSteps('第一步：洗菜\n第二步：切菜')).toEqual(['洗菜', '切菜'])
    expect(splitSteps('1️⃣洗菜\n2️⃣切菜')).toEqual(['洗菜', '切菜'])
    expect(splitSteps('①洗菜②切菜③下锅')).toEqual(['洗菜', '切菜', '下锅'])
    expect(splitSteps('1、洗菜 2、切菜 3、下锅')).toEqual(['洗菜', '切菜', '下锅'])
    expect(splitSteps('1 洗菜\n2 切菜\n3 分钟后出锅')).toEqual(['洗菜', '切菜', '3 分钟后出锅'])
  })

  it('没有编号时一行一步；逗号结尾的接上下一行；整段按句号分', () => {
    expect(splitSteps('番茄切块\n热锅放油，\n下鸡蛋')).toEqual(['番茄切块', '热锅放油，下鸡蛋'])
    expect(
      splitSteps(
        '五花肉切块冷水下锅焯水捞出洗净。锅里放冰糖小火炒到冒泡。下肉翻炒上色，加开水没过肉小火焖四十五分钟。收汁。',
      ),
    ).toEqual([
      '五花肉切块冷水下锅焯水捞出洗净。',
      '锅里放冰糖小火炒到冒泡。',
      '下肉翻炒上色，加开水没过肉小火焖四十五分钟。收汁。',
    ])
  })

  it('截图里断开的行接回去', () => {
    expect(splitSteps('热锅多放一点油，蛋液倒进去快速划\n散，盛出备用。\n番茄下锅炒出汁。', true)).toEqual([
      '热锅多放一点油，蛋液倒进去快速划散，盛出备用。',
      '番茄下锅炒出汁。',
    ])
  })
})

describe('整段菜谱', () => {
  it('小红书文案：标题、食材分组、步骤、贴士、话题分开，广告词去掉', () => {
    const r = parseRecipeText(`【番茄炒蛋 - 阿姨的厨房 | 小红书】http://xhslink.com/a/abc
今天分享一道超级下饭的家常菜，2人份
🍅食材：番茄2个、鸡蛋3个
调料：盐 1小勺，糖 半勺
📝做法步骤：
1️⃣番茄切块，鸡蛋打散
2️⃣热锅多放油，下蛋液划散盛出
3️⃣番茄炒 3 分钟出汁，倒回鸡蛋
💡小贴士：糖能中和酸味
#家常菜 #快手菜[话题]#
复制本条信息，打开【小红书】App查看精彩内容！`)
    expect(r).toMatchObject({
      title: '番茄炒蛋',
      servings: 2,
      ingredients: [
        { name: '番茄', amount: '2 个', group: '' },
        { name: '鸡蛋', amount: '3 个', group: '' },
        { name: '盐', amount: '1 小勺', group: '调料' },
        { name: '糖', amount: '半勺', group: '调料' },
      ],
      steps: ['番茄切块，鸡蛋打散', '热锅多放油，下蛋液划散盛出', '番茄炒 3 分钟出汁，倒回鸡蛋'],
      tips: '糖能中和酸味',
      tags: ['家常菜', '快手菜'],
    })
    expect(r.intro).toBe('今天分享一道超级下饭的家常菜，2人份')
  })

  it('没有小标题：带用量的短行当食材，其余当步骤，第一行当菜名', () => {
    const r = parseRecipeText(
      '蒜蓉西兰花\n西兰花 1 棵\n蒜 4 瓣\n西兰花掰小朵焯水 1 分钟\n爆香蒜末，下西兰花翻炒，加盐出锅',
    )
    expect(r.title).toBe('蒜蓉西兰花')
    expect(r.ingredients.map((i) => i.name)).toEqual(['西兰花', '蒜'])
    expect(r.steps).toEqual(['西兰花掰小朵焯水 1 分钟', '爆香蒜末，下西兰花翻炒，加盐出锅'])
  })

  it('英文菜谱', () => {
    const r = parseRecipeText(
      'Ingredients\n2 tbsp soy sauce\n1 lb chicken thighs\nInstructions\n1. Marinate for 15 minutes.\n2. Bake at 375°F for 20 minutes.\nServes 4',
    )
    expect(r.ingredients).toHaveLength(2)
    expect(r.steps[1]).toContain('375°F')
    expect(r.servings).toBe(4)
  })

  it('认不出结构的话原样留下，不丢', () => {
    const r = parseRecipeText('这家店的小笼包真的很好吃，下次还来')
    expect(r.steps).toEqual([])
    expect(r.intro).toContain('小笼包')
  })
})
