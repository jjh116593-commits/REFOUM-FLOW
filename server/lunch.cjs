'use strict';

const clean = (value, max) => typeof value === 'string'
  ? value.normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';

function settings(env) {
  return {
    place: clean(env.REFOUM_LUNCH_PLACE, 80),
    road: clean(env.REFOUM_LUNCH_ROAD, 160),
    detail: clean(env.REFOUM_LUNCH_DETAIL, 80),
    naver: false
  };
}

module.exports={settings};
