// Daily & Weekly Prayer Streak, Mosque Ladder, and Collectible Medallions Engine
// Stores all check-ins locally in localStorage with zero external tracking.

export const PRAYER_KEYS = ['fajr', 'zuhr', 'asr', 'maghrib', 'ishaa'];
const STORAGE_KEY = 'prayer_board_streaks_v1';

const DAY_LABELS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_LABELS_UR = ['پیر', 'منگل', 'بدھ', 'جمعرات', 'جمعہ', 'ہفتہ', 'اتوار'];

export const ENCOURAGEMENTS = {
  general: {
    en: [
      { quote: '“Surely, Prayer keeps one away from indecency and manifest evil.”', ref: 'Holy Qur’an 29:46' },
      { quote: '“Verily, in the remembrance of Allah do hearts find comfort.”', ref: 'Holy Qur’an 13:29' },
      { quote: '“The most beloved deeds to Allah are those done consistently, even if small.”', ref: 'Sahih al-Bukhari 6465' },
      { quote: '“Guard strictly your Prayers, and especially the middle Prayer.”', ref: 'Holy Qur’an 2:239' }
    ],
    ur: [
      { quote: '«یقیناً نماز بے حیائی اور ناپسندیدہ باتوں سے روکتی ہے۔»', ref: 'Holy Qur’an 29:46' },
      { quote: '«خبردار! اللہ کے ذکر سے ہی دل اطمینان پاتے ہیں۔»', ref: 'Holy Qur’an 13:29' },
      { quote: '«اللہ کو سب سے زیادہ پسند وہ عمل ہے جو ہمیشہ کیا جائے خواہ تھوڑا ہی ہو۔»', ref: 'Sahih al-Bukhari 6465' },
      { quote: '«نمازوں کی حفاظت کرو اور خاص طور پر درمیانی نماز کی۔»', ref: 'Holy Qur’an 2:239' }
    ]
  },
  mosque: {
    en: [
      { quote: '“Prayer in congregation is twenty-seven degrees more excellent than praying alone.”', ref: 'Sahih al-Bukhari 645' },
      { quote: '“Whoever goes to the mosque in the morning or evening, Allah prepares for him an honorable place in Paradise every time he goes.”', ref: 'Sahih al-Bukhari 662' }
    ],
    ur: [
      { quote: '«باجماعت نماز اکیلے نماز پڑھنے سے ستائیس گنا زیادہ فضیلت رکھتی ہے۔»', ref: 'Sahih al-Bukhari 645' },
      { quote: '«جو صبح یا شام مسجد کی طرف جاتا ہے اللہ ہر بار اس کے لیے جنت میں مہمان نوازی تیار فرماتا ہے۔»', ref: 'Sahih al-Bukhari 662' }
    ]
  },
  completeDay: {
    en: [
      { quote: 'Alhamdulillah — all 5 prayers guarded today. Consistency builds a serene heart.', ref: '5/5 Complete Day' },
      { quote: '“And those who are watchful of their Prayers — these shall be in gardens, honoured.”', ref: 'Holy Qur’an 70:35–36' }
    ],
    ur: [
      { quote: 'الحمدللہ — آج کی پانچوں نمازیں مکمل ہو گئیں۔ استقامت دل کو سکون بخشتی ہے۔', ref: '5/5 مکمل دن' },
      { quote: '«اور جو اپنی نمازوں کی حفاظت کرتے ہیں، یہی لوگ جنتوں میں عزت کے ساتھ ہوں گے۔»', ref: 'Holy Qur’an 70:35–36' }
    ]
  }
};

export const BADGE_DEFS = [
  {
    id: 'steadfast',
    image: './badges/steadfast.jpg',
    titleEn: 'Steadfast Day',
    titleUr: 'پابندِ نماز',
    descEn: 'Complete all 5 prayers in a day',
    descUr: 'ایک دن کی پانچوں نمازیں مکمل کریں',
    loreEn: 'Five golden stars set in emerald enamel — awarded for guarding every prescribed prayer from dawn to night.',
    loreUr: 'پانچ سنہری ستارے — فجر سے عشاء تک پانچوں نمازوں کی حفاظت پر عطا کیا جاتا ہے۔',
    target: 1
  },
  {
    id: 'dawn',
    image: './badges/dawn.jpg',
    titleEn: 'Dawn Seeker',
    titleUr: 'طالبِ فجر',
    descEn: 'Pray Fajr 3 days in a row',
    descUr: 'مسلسل ۳ دن فجر کی نماز ادا کریں',
    loreEn: 'Crescent and golden dawn rays over the minaret — for rising before sunrise and beginning the day in Allah’s protection.',
    loreUr: 'مینار کے پیچھے فجر کی سنہری کرنیں — طلوعِ آفتاب سے پہلے اٹھ کر دن کا آغاز نماز سے کرنے پر۔',
    target: 3
  },
  {
    id: 'footstep',
    image: './badges/footstep.jpg',
    titleEn: 'First Footstep',
    titleUr: 'مسجد کا پہلا قدم',
    descEn: 'Log your first prayer at the mosque',
    descUr: 'مسجد میں پہلی باجماعت نماز درج کریں',
    loreEn: 'An illuminated mosque threshold — honoring the first step into the House of Allah for congregational prayer.',
    loreUr: 'مسجد کا روشن دروازہ — اللہ کے گھر میں باجماعت نماز کے پہلے قدم کی یادگار۔',
    target: 1
  },
  {
    id: 'lantern',
    image: './badges/lantern.jpg',
    titleEn: '5-Day Lantern',
    titleUr: '۵ دن کا چراغ',
    descEn: 'Reach a 5-day 5/5 streak',
    descUr: 'مسلسل ۵ مکمل دنوں کا سلسلہ',
    loreEn: 'A pierced-brass sanctuary lantern — symbolizing steady light maintained across five unbroken days of prayer.',
    loreUr: 'مسجد کی روشن قندیل — مسلسل پانچ دن پانچوں نمازوں کی پابندی کی علامت۔',
    target: 5
  },
  {
    id: 'regular',
    image: './badges/regular.jpg',
    titleEn: 'Mosque Regular',
    titleUr: 'مسجد کا عادی',
    descEn: 'Meet your weekly mosque goal',
    descUr: 'ہفتہ وار مسجد کا ہدف پورا کریں',
    loreEn: 'Dome and twin minarets in scalloped gold — earned by making congregational prayer a rhythm of your week.',
    loreUr: 'سنہری گنبد اور دو مینار — ہفتہ وار باجماعت نماز کو معمول بنانے پر۔',
    target: 3
  },
  {
    id: 'sanctuary',
    image: './badges/sanctuary.jpg',
    titleEn: '7-Day Sanctuary',
    titleUr: 'ہفتہ وار استقامت',
    descEn: 'Complete a full 7-day week (35/35)',
    descUr: 'پورا ہفتہ پانچوں نمازیں (۳۵/۳۵)',
    loreEn: 'The grand eight-pointed Rub el Hizb medallion — awarded for an entire week of unbroken devotion.',
    loreUr: 'آٹھ کونے والا شاہی تمغہ — پورے ہفتے کی کامل استقامت پر عطا کیا جاتا ہے۔',
    target: 7
  }
];

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function formatDateKey(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function addDays(date, delta) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() + delta);
  return d;
}

function getMondayOfWeek(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0=Sun, 1=Mon..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function emptyDayLog() {
  return { fajr: null, zuhr: null, asr: null, maghrib: null, ishaa: null };
}

export class StreakManager {
  constructor() {
    this.data = this._load();
    this.encourageCursor = 0;
  }

  _load() {
    const defaults = {
      days: {}, // { 'YYYY-MM-DD': { fajr, zuhr, asr, maghrib, ishaa } }
      mercyShield: true,
      mosqueGoal: 3, // 1 | 3 | 7
      bestDailyStreak: 0,
      unlockedDates: {} // { badgeId: 'YYYY-MM-DD' }
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        ...defaults,
        ...parsed,
        days: parsed.days && typeof parsed.days === 'object' ? parsed.days : {},
        unlockedDates: parsed.unlockedDates && typeof parsed.unlockedDates === 'object' ? parsed.unlockedDates : {}
      };
    } catch {
      return defaults;
    }
  }

  _save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota errors
    }
  }

  getDayLog(dateKey) {
    const existing = this.data.days[dateKey];
    if (!existing) return emptyDayLog();
    return {
      fajr: existing.fajr || null,
      zuhr: existing.zuhr || null,
      asr: existing.asr || null,
      maghrib: existing.maghrib || null,
      ishaa: existing.ishaa || null
    };
  }

  countDay(log) {
    let n = 0;
    for (const k of PRAYER_KEYS) {
      if (log[k]) n++;
    }
    return n;
  }

  countMosqueInDay(log) {
    let n = 0;
    for (const k of PRAYER_KEYS) {
      if (log[k] === 'mosque') n++;
    }
    return n;
  }

  setMercyShield(enabled) {
    this.data.mercyShield = !!enabled;
    this._save();
  }

  setMosqueGoal(goal) {
    const g = Number(goal);
    if ([1, 3, 7].includes(g)) {
      this.data.mosqueGoal = g;
      this._save();
    }
  }

  setPrayerStatus(prayerKey, mode, now = new Date()) {
    if (!PRAYER_KEYS.includes(prayerKey)) return null;
    const todayKey = formatDateKey(now);
    const log = this.getDayLog(todayKey);
    const prev = log[prayerKey];
    const next = prev === mode ? null : mode;
    log[prayerKey] = next;
    this.data.days[todayKey] = log;

    const beforeUnlocked = new Set(Object.keys(this.data.unlockedDates));
    const stats = this.getStats(now);

    const newlyUnlocked = [];
    for (const b of stats.badges) {
      if (b.unlocked && !beforeUnlocked.has(b.id)) {
        this.data.unlockedDates[b.id] = todayKey;
        b.unlockedDate = todayKey;
        newlyUnlocked.push(b);
      }
    }

    if (stats.dailyStreak > (this.data.bestDailyStreak || 0)) {
      this.data.bestDailyStreak = stats.dailyStreak;
      stats.bestDailyStreak = stats.dailyStreak;
    }

    this._save();
    this.encourageCursor++;

    let bucket = 'general';
    if (next === 'mosque') bucket = 'mosque';
    else if (stats.todayCount === 5 && next) bucket = 'completeDay';

    return {
      prayerKey,
      prev,
      status: next,
      stats,
      newlyUnlocked,
      bucket
    };
  }

  getEncouragement(lang = 'en', bucket = 'general') {
    const group = ENCOURAGEMENTS[bucket] || ENCOURAGEMENTS.general;
    const list = group[lang] || group.en;
    return list[this.encourageCursor % list.length];
  }

  _computeDailyStreak(now = new Date()) {
    const todayKey = formatDateKey(now);
    const todayCount = this.countDay(this.getDayLog(todayKey));
    let streak = 0;
    // If today is already 5/5, start from today; otherwise count unbroken days up to yesterday
    let cursor = todayCount === 5 ? now : addDays(now, -1);
    for (let i = 0; i < 400; i++) {
      const k = formatDateKey(cursor);
      if (this.countDay(this.getDayLog(k)) === 5) {
        streak++;
        cursor = addDays(cursor, -1);
      } else {
        break;
      }
    }
    return streak;
  }

  _computeFajrStreak(now = new Date()) {
    const todayKey = formatDateKey(now);
    const hasToday = Boolean(this.getDayLog(todayKey).fajr);
    let streak = 0;
    let cursor = hasToday ? now : addDays(now, -1);
    for (let i = 0; i < 400; i++) {
      const k = formatDateKey(cursor);
      if (this.getDayLog(k).fajr) {
        streak++;
        cursor = addDays(cursor, -1);
      } else {
        break;
      }
    }
    return streak;
  }

  _computeWeeklyStreak(now = new Date()) {
    const minDaysRequired = this.data.mercyShield ? 6 : 7;
    const thisMon = getMondayOfWeek(now);
    const checkWeekComplete = (monDate) => {
      let completeDays = 0;
      for (let i = 0; i < 7; i++) {
        const k = formatDateKey(addDays(monDate, i));
        if (this.countDay(this.getDayLog(k)) === 5) completeDays++;
      }
      return completeDays >= minDaysRequired;
    };

    let streak = 0;
    if (checkWeekComplete(thisMon)) streak++;
    let prevMon = addDays(thisMon, -7);
    for (let w = 0; w < 60; w++) {
      if (checkWeekComplete(prevMon)) {
        streak++;
        prevMon = addDays(prevMon, -7);
      } else {
        break;
      }
    }
    return streak;
  }

  getStats(now = new Date()) {
    const todayKey = formatDateKey(now);
    const todayLog = this.getDayLog(todayKey);
    const todayCount = this.countDay(todayLog);
    const mon = getMondayOfWeek(now);

    const weekDays = [];
    let weekTotalPrayers = 0;
    let weekMosqueCount = 0;
    let weekCompleteDays = 0;

    for (let i = 0; i < 7; i++) {
      const d = addDays(mon, i);
      const dk = formatDateKey(d);
      const log = this.getDayLog(dk);
      const count = this.countDay(log);
      const mosqueCount = this.countMosqueInDay(log);
      const complete = count === 5;
      weekTotalPrayers += count;
      weekMosqueCount += mosqueCount;
      if (complete) weekCompleteDays++;
      weekDays.push({
        dateKey: dk,
        dayIndex: i,
        dayEn: DAY_LABELS_EN[i],
        dayUr: DAY_LABELS_UR[i],
        isToday: dk === todayKey,
        log,
        count,
        mosqueCount,
        complete
      });
    }

    let totalCompleteDaysEver = 0;
    let totalMosqueEver = 0;
    for (const dk of Object.keys(this.data.days)) {
      const log = this.getDayLog(dk);
      if (this.countDay(log) === 5) totalCompleteDaysEver++;
      totalMosqueEver += this.countMosqueInDay(log);
    }

    const dailyStreak = this._computeDailyStreak(now);
    const bestDailyStreak = Math.max(dailyStreak, this.data.bestDailyStreak || 0);
    const fajrStreak = this._computeFajrStreak(now);
    const weeklyStreak = this._computeWeeklyStreak(now);
    const mosqueGoal = this.data.mosqueGoal || 3;

    const badges = BADGE_DEFS.map((def) => {
      const savedDate = this.data.unlockedDates[def.id] || null;
      let progress = 0;
      let target = def.target;
      let conditionMet = false;

      if (def.id === 'steadfast') {
        progress = Math.min(1, totalCompleteDaysEver);
        conditionMet = totalCompleteDaysEver >= 1;
      } else if (def.id === 'dawn') {
        progress = Math.min(3, fajrStreak);
        conditionMet = fajrStreak >= 3;
      } else if (def.id === 'footstep') {
        progress = Math.min(1, totalMosqueEver);
        conditionMet = totalMosqueEver >= 1;
      } else if (def.id === 'lantern') {
        progress = Math.min(5, bestDailyStreak);
        conditionMet = bestDailyStreak >= 5;
      } else if (def.id === 'regular') {
        target = mosqueGoal;
        progress = Math.min(target, weekMosqueCount);
        conditionMet = weekMosqueCount >= target;
      } else if (def.id === 'sanctuary') {
        progress = Math.min(7, weekCompleteDays);
        conditionMet = weekCompleteDays >= 7 || weeklyStreak >= 1;
      }

      const unlocked = Boolean(savedDate) || conditionMet;
      const progressPct = unlocked ? 100 : Math.round((progress / Math.max(1, target)) * 100);

      return {
        ...def,
        target,
        progress: unlocked ? target : progress,
        progressPct,
        unlocked,
        unlockedDate: savedDate
      };
    });

    return {
      todayKey,
      todayLog,
      todayCount,
      dailyStreak,
      bestDailyStreak,
      fajrStreak,
      weeklyStreak,
      weekDays,
      weekTotalPrayers,
      weekMosqueCount,
      weekCompleteDays,
      totalCompleteDaysEver,
      totalMosqueEver,
      mosqueGoal,
      mercyShield: this.data.mercyShield,
      badges
    };
  }
}
