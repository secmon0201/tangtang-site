'use strict';

const api = 'https://tangtang.secmon.cn/business/';
const bundle = new URL('.', document.currentScript.src);
const page = document.body.dataset.page;
const $ = selector => document.querySelector(selector);
const copyIcon = $('.copy-main svg');
const params = () => new URLSearchParams(location.search);
const icon = () => copyIcon.cloneNode(true);
const time = value => new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
}).format(new Date(value));

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function linkState(values, replace = false) {
  const url = new URL(location.href);
  url.search = new URLSearchParams(values).toString();
  if (url.href !== location.href) history[replace ? 'replaceState' : 'pushState']({}, '', url);
}

let toastTimer;
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2100);
}

document.addEventListener('click', async event => {
  const button = event.target.closest('[data-copy]');
  if (!button) return;
  const command = button.dataset.copy;
  const copiedNotice = button.classList.contains('template')
    ? (command.includes('@') ? '已复制模板，请在 QQ 里选择 @ 对象' : '已复制模板，请按需填写参数后再发送')
    : '已复制，回到 QQ 群发送吧';
  try {
    await navigator.clipboard.writeText(command);
    toast(copiedNotice);
  } catch {
    const field = element('textarea');
    field.value = command;
    field.setAttribute('aria-label', '手动复制指令');
    field.readOnly = true;
    document.body.append(field);
    field.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch { /* use the select dialog below */ }
    field.remove();
    button.focus({preventScroll:true});
    if (copied) toast(copiedNotice);
    else window.prompt(button.classList.contains('template') ? '复制模板后请先填好参数' : '请长按或选中指令复制', command);
  }
});

async function readJSON(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 19000);
  try {
    const response = await fetch(url, {credentials:'omit', referrerPolicy:'no-referrer', signal:controller.signal});
    if (!response.ok) throw new Error('request failed');
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function empty(title, message, retry) {
  const box = element('div','empty');
  box.append(element('strong','',title), element('p','',message));
  if (retry) {
    const button = element('button','button small','重新加载');
    button.addEventListener('click', retry, {once:true});
    box.append(button);
  }
  return box;
}

// Dates and wall clock times come from the same Shanghai calendar as the QQ cards.
let calendar;
let refreshing = false;
function liveRow(day, item) {
  const start = day.date + 'T' + item.time + ':00+08:00';
  const row = element('article', 'event');
  row.classList.toggle('past', Date.parse(start) < Date.now());
  row.classList.toggle('focus', item.highlighted);
  const at = element('time','',item.time);
  at.dateTime = start;
  const main = element('div','event-main');
  const title = element('strong');
  title.append(element('span','tag',(item.highlighted ? '★ ' : '') + (item.label || '直播')),
    document.createTextNode((item.content || '直播内容待定').replace(item.label + ' ', (hit, pos) => pos === 0 ? '' : hit)));
  main.append(title,element('div','hosts',item.hosts.join(' · ') || '成员待定'));
  row.append(at,main);
  return row;
}

function drawCalendar() {
  if (!calendar) return;
  const {days, today, source_updated_at: updated, stale} = calendar;
  const index = days.findIndex(d => d.date === today);
  const home = page === 'home';
  const options = params();
  let view = home ? 'today' : options.get('view');
  if (!['today','tomorrow','week','next'].includes(view)) view = 'today';
  let selected = view === 'today' ? index : view === 'tomorrow' ? index+1 : -1;
  if (!home && options.has('day')) {
    const pos = days.findIndex(d => d.date === options.get('day'));
    if (pos >= 0) {
      selected = pos;
      view = pos === index ? 'today' : pos === index+1 ? 'tomorrow' : 'day';
    }
  }
  const first = selected >= 7 || view === 'next' ? 7 : 0;
  const week = days.slice(first,first + 7);
  const targets = selected >= 0 ? [days[selected]] : week;
  const meta = $('#meta');
  const events = $('#events');
  events.replaceChildren();
  meta.replaceChildren();
  if (home) {
    meta.append(element('span','',days[index].date_label + ' ' + days[index].weekday + ' · 北京时间'));
  } else {
    for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed',b.dataset.view === view);
    const label = d => Number(d.date.slice(5,7)) + '月' + Number(d.date.slice(-2)) + '日';
    $('#month').textContent = label(week[0]) + ' — ' + label(week[6]);
    $('#week').replaceChildren(...week.map(d => {
      const button = element('button', d.items.length ? 'has' : '');
      button.type = 'button';
      if (d.date === today) button.classList.add('today');
      const n = d.items.length;
      button.setAttribute('aria-pressed', d.date === days[selected]?.date);
      button.setAttribute('aria-label', label(d) + ' ' + d.weekday + ' ' + n + '场');
      button.append(element('small','',d.date === today ? '今天' : d.weekday),
        element('b','',Number(d.date.slice(-2))),element('span','',n ? n + ' 场' : '—'));
      button.onclick = () => {
        linkState({day:d.date});
        drawCalendar();
        $('#week [aria-pressed="true"]')?.focus({preventScroll:true});
      };
      return button;
    }));
    const total = targets.reduce((sum,day) => sum + day.items.length,0);
    meta.append(element('span','', (selected >= 0 ? label(days[selected]) : view === 'week' ? '本周' : '下周') + ' · ' + total + ' 场'));
  }
  if (stale) meta.append(element('span','stale','上次同步的日程，可能有变动'));
  if (updated && (!home || stale)) meta.append(element('span','','来源更新于 ' + time(updated)));
  for (const day of targets) {
    if (!day.items.length) continue;
    if (selected < 0) {
      const title = element('h3','day-title',day.date_label + ' ' + day.weekday);
      title.append(element('span','',day.items.length + ' 场'));
      events.append(title);
    }
    events.append(...day.items.map(item => liveRow(day,item)));
  }
  if (!events.childElementCount) events.append(empty('暂时没有排期','可以换一天看看，或稍后再来。'));
}

async function refreshCalendar() {
  if (refreshing) return;
  refreshing = true;
  if (!calendar) $('#events').replaceChildren(element('p','waiting','正在读取枝江日历…'));
  try {
    const next = await readJSON(api + 'schedule/api/calendar');
    if (!Array.isArray(next.days) || next.days.length !== 14 ||
      !next.days.slice(0,7).some(day => day.date === next.today) ||
      !next.days.every(day => Array.isArray(day.items))) throw new Error('invalid calendar');
    calendar = next;
    drawCalendar();
  } catch {
    if (calendar) {
      calendar.stale = true;
      drawCalendar();
    } else {
      $('#events').replaceChildren(empty('日历暂时无法更新','可以稍后重试，或在 QQ 群里发送 #今日直播。',refreshCalendar));
    }
  } finally { refreshing = false; }
}

let groups = [];
function commandNode(command) {
  if (!command.startsWith('#') && !command.startsWith('娅娅') && !command.startsWith('ark') && !command.includes('#丢给')) {
    return element('span','cmd-hint',command);
  }
  const node = element('button','cmd',command);
  node.type = 'button';
  node.dataset.copy = command;
  const template = /\[|<|@|关键词|QQ号|开\|关|四字词/.test(command);
  if (template) {
    node.classList.add('template');
    node.append(element('span','cmd-type','模板'));
  }
  node.setAttribute('aria-label',(template ? '复制模板 ' : '复制 ') + command);
  node.append(icon());
  return node;
}

function drawGuide() {
  const search = $('#search');
  const query = search.value.trim().toLowerCase();
  const active = query ? '' : params().get('category') || 'start';
  const fallback = groups.find(group => group.key === active) || groups[0];
  const nav = $('#categories');
  const manual = $('#manual');
  const offset = nav.scrollLeft;
  nav.replaceChildren();
  manual.replaceChildren();
  for (const group of groups) {
    const chosen = group.key === fallback.key && !query;
    const tab = element('button','',group.label);
    tab.type = 'button';
    tab.setAttribute('aria-pressed',chosen);
    tab.append(element('small','',group.item_count));
    tab.onclick = () => {
      search.value = '';
      linkState({category:group.key});
      drawGuide();
      const current = nav.querySelector('[aria-pressed="true"]');
      current.focus({preventScroll:true});

    };
    nav.append(tab);
    if (!chosen && !query) continue;
    const items = group.sections.flatMap(section => section.items).filter(item =>
      [group.label, group.title, item.title, item.command, item.description].join(' ').toLowerCase().includes(query));
    if (!items.length) continue;
    const box = element('section','panel');
    box.append(element('h2','',group.title),element('p','',group.description));
    for (const item of items) {
      const row = element('div','help-row');
      const description = element('div');
      description.append(element('h3','',item.title),element('p','',item.description));
      const commands = element('div','commands');
      if (item.available === false) {
        commands.append(element('span','stale','暂未开放'));
      } else {
        for (const command of item.command.split(/\n|\s+\/\s+/)) commands.append(commandNode(command.trim()));
      }
      row.append(description,commands);
      box.append(row);
    }
    if (group.key === 'live') {
      const link = element('a','button small','打开直播日历');
      link.href = '../calendar/';
      box.append(link);
    }
    manual.append(box);
  }
  nav.scrollLeft = offset;
  const selected = nav.querySelector('[aria-pressed="true"]');
  if (selected && nav.scrollWidth > nav.clientWidth) {
    const bounds = selected.getBoundingClientRect();
    const frame = nav.getBoundingClientRect();
    if (bounds.left < frame.left || bounds.right > frame.right) {
      nav.scrollLeft += bounds.left - frame.left - (frame.width - bounds.width)/2;
    }
  }
  if (!manual.childElementCount) manual.append(empty('没有找到对应的指令','试试“直播”、“骰子”或“发言”。'));
}

async function loadGuide() {
  const manual = $('#manual');
  const setGuide = data => {
    if (!Array.isArray(data.groups) || !data.groups.length) throw new Error('invalid guide');
    groups = data.groups;
    drawGuide();
  };
  try { setGuide(await readJSON(new URL('help.json',bundle))); } catch { /* try current guide */ }
  try { setGuide(await readJSON(api + 'help/api')); }
  catch {
    if (!groups.length) manual.replaceChildren(empty('暂时无法获取指令','你也可以在 QQ 群中发送 #帮助文字。',loadGuide));
    else $('#help-source').prepend(element('span','stale','正在使用随站手册。 '));
  }
}

if (page === 'help') {
  const search = $('#search');
  const restore = () => { search.value = ''; if (groups.length) drawGuide(); };
  search.addEventListener('input', () => { if (groups.length) drawGuide(); });
  document.addEventListener('keydown', event => {
    if (event.key === '/' && event.target !== search && !event.ctrlKey && !event.metaKey) {
      event.preventDefault(); search.focus();
    }
  });
  window.addEventListener('popstate',restore);
  loadGuide();
} else {
  document.querySelectorAll('[data-view]').forEach(button => button.onclick = () => {
    linkState({view:button.dataset.view}); drawCalendar();
  });
  window.addEventListener('popstate',drawCalendar);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && (!calendar || Date.now() - Date.parse(calendar.generated_at) > 300000)) refreshCalendar();
  });
  setInterval(() => { if (!document.hidden) refreshCalendar(); }, 15*60*1000);
  refreshCalendar();
}
