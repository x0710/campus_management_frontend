/**
 * 漂流瓶 mock API
 * ------------------------------------------------------------
 * 后端就绪后：
 * 1. 将 API_CONFIG.mock 改为 false；
 * 2. 将 API_CONFIG.baseUrl 改为真实服务地址（同源可留空字符串）；
 * 3. 三个函数名与返回字段保持不变即可直接替换。
 *
 * 预留接口：
 * POST /api/bottle/throw        { content }
 * GET  /api/bottle/fetch        -> { bottleId, content, hasEasterEgg, easterEggInfo }
 * GET  /api/easter-egg/album    -> { total, collected, items }
 *
 * 当前所有数据只存在内存中，刷新页面即重置。
 */
(function () {
  'use strict';

  const API_CONFIG = {
    mock: true,
    baseUrl: '',
    endpoints: {
      throw: '/api/bottle/throw',
      fetch: '/api/bottle/fetch',
      album: '/api/easter-egg/album'
    },
    // 前端联调用的固定概率：0.3 = 30%，可临时改成 0.5、1 测试
    easterEggChance: 0.3
  };

  const SEED_BOTTLES = [
    {
      id: 'seed-01',
      content: '图书馆闭馆前最后十分钟，有人把一本《海子的诗》放回了三楼靠窗的位置。如果你看到这句话，希望你也喜欢那句“面朝大海”。'
    },
    {
      id: 'seed-02',
      content: '今天在操场看到了很好看的晚霞，想找个人分享，但通讯录翻了一遍，又默默关掉了。'
    },
    {
      id: 'seed-03',
      content: '如果你也正在为考研焦虑，请记得，慢慢来也是一种前进。'
    },
    {
      id: 'seed-04',
      content: '食堂二楼的阿姨今天多给了我一勺土豆，我开心了一整个下午。'
    },
    {
      id: 'seed-05',
      content: '给三年后的自己：不要变成无趣的大人。'
    },
    {
      id: 'seed-06',
      content: '我在教学楼天台藏了一颗糖，可惜不能告诉你具体在哪里。'
    },
    {
      id: 'seed-07',
      content: '下雨了，没带伞。有人从图书馆门口递给我一把伞，没留名字。谢谢你，陌生人。'
    },
    {
      id: 'seed-08',
      content: '想知道，有没有人像我一样，喜欢在晚自习后绕远路回宿舍。'
    },
    {
      id: 'seed-09',
      content: '今天鼓起勇气和暗恋的人打了招呼，虽然只说了一句“早”。'
    },
    {
      id: 'seed-10',
      content: '毕业前想把校园的每一个角落再走一遍。'
    }
  ];

  const memory = {
    thrown: [],
    unlockedIds: new Set(),
    lastBottleId: null,
    lastEggId: null
  };

  let serial = 1000;

  const wait = (min, max) =>
    new Promise((resolve) => window.setTimeout(resolve, min + Math.random() * (max - min)));

  const pad = (number) => String(number).padStart(2, '0');

  const eggCatalog = () => (Array.isArray(window.EASTER_EGGS) ? window.EASTER_EGGS : []);

  function eggDisplayName(egg, index) {
    return egg.name || `彩蛋 ${pad(index + 1)}`;
  }

  function isEggForced() {
    if (typeof window.__DRIFT_BOTTLE_FORCE_EGG__ === 'boolean') {
      return window.__DRIFT_BOTTLE_FORCE_EGG__;
    }
    const value = new URLSearchParams(window.location.search).get('egg');
    return value === '1' || value === 'always' || value === 'true';
  }

  function isEggDisabled() {
    const value = new URLSearchParams(window.location.search).get('egg');
    return value === '0' || value === 'never' || value === 'false';
  }

  function serializeEgg(egg, index) {
    return {
      id: egg.id,
      index,
      slot: index + 1,
      icon: egg.icon || 'spark',
      name: eggDisplayName(egg, index),
      content: egg.content || '',
      hint: egg.hint || ''
    };
  }

  function pickLockedEgg() {
    const eggs = eggCatalog();
    const locked = eggs
      .map((egg, index) => ({ egg, index }))
      .filter(({ egg }) => !memory.unlockedIds.has(egg.id))
      .filter(({ index }) => index !== memory.lastEggId);

    if (!locked.length) {
      const fallback = eggs
        .map((egg, index) => ({ egg, index }))
        .filter(({ egg }) => !memory.unlockedIds.has(egg.id));
      return fallback.length ? fallback[Math.floor(Math.random() * fallback.length)] : null;
    }

    return locked[Math.floor(Math.random() * locked.length)];
  }

  function pickBottle() {
    const pool = SEED_BOTTLES.concat(memory.thrown);
    const candidates = pool.filter((bottle) => bottle.id !== memory.lastBottleId);
    const source = candidates.length ? candidates : pool;
    return source[Math.floor(Math.random() * source.length)];
  }

  async function request(path, options = {}) {
    const response = await fetch(API_CONFIG.baseUrl + path, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    });

    if (!response.ok) {
      throw new Error(`接口请求失败（${response.status}）`);
    }

    return response.json();
  }

  /** POST /api/bottle/throw */
  async function throwBottle(content) {
    const text = String(content == null ? '' : content).trim();

    if (!text) {
      throw new Error('写点什么再投进河里吧');
    }

    if (!API_CONFIG.mock) {
      return request(API_CONFIG.endpoints.throw, {
        method: 'POST',
        body: JSON.stringify({ content: text })
      });
    }

    await wait(420, 720);
    serial += 1;

    const bottle = {
      id: `bottle-${serial}`,
      content: text,
      createdAt: Date.now()
    };

    memory.thrown.push(bottle);
    memory.lastBottleId = bottle.id;

    return {
      bottleId: bottle.id,
      content: bottle.content,
      createdAt: bottle.createdAt
    };
  }

  /** GET /api/bottle/fetch */
  async function fetchBottle() {
    if (!API_CONFIG.mock) {
      return request(API_CONFIG.endpoints.fetch, { method: 'GET' });
    }

    await wait(560, 900);
    const bottle = pickBottle();
    memory.lastBottleId = bottle.id;

    const eggs = eggCatalog();
    const hasAvailableEgg = eggs.some((egg) => !memory.unlockedIds.has(egg.id));
    const forced = isEggForced();
    const roll = Math.random();
    const chance = isEggDisabled() ? 0 : API_CONFIG.easterEggChance;
    let easterEggInfo = null;

    if (hasAvailableEgg && (forced || roll < chance)) {
      const picked = pickLockedEgg();
      if (picked) {
        memory.unlockedIds.add(picked.egg.id);
        memory.lastEggId = picked.index;
        easterEggInfo = serializeEgg(picked.egg, picked.index);
        easterEggInfo.content = picked.egg.content || '';
      }
    }

    return {
      bottleId: bottle.id,
      content: bottle.content,
      hasEasterEgg: Boolean(easterEggInfo),
      easterEggInfo
    };
  }

  /** GET /api/easter-egg/album */
  async function fetchEasterEggAlbum() {
    if (!API_CONFIG.mock) {
      return request(API_CONFIG.endpoints.album, { method: 'GET' });
    }

    await wait(180, 360);
    const eggs = eggCatalog();
    const items = eggs.map((egg, index) => {
      const unlocked = memory.unlockedIds.has(egg.id);
      return {
        id: egg.id,
        index,
        slot: index + 1,
        icon: egg.icon || 'spark',
        unlocked,
        name: unlocked ? eggDisplayName(egg, index) : '',
        content: unlocked ? egg.content || '' : '',
        hint: unlocked ? egg.hint || '' : ''
      };
    });

    return {
      total: items.length,
      collected: items.filter((item) => item.unlocked).length,
      items
    };
  }

  window.BottleAPI = {
    config: API_CONFIG,
    throwBottle,
    fetchBottle,
    fetchEasterEggAlbum,
    // 仅用于前端调试，不参与页面逻辑
    __debug: {
      memory,
      resetEggs() {
        memory.unlockedIds.clear();
        memory.lastEggId = null;
      }
    }
  };
})();
