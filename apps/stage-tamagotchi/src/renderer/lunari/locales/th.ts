import type en from './en'

/** Thai strings of lunari. `satisfies` keeps the keys in step with English. */
export default {
  'settings': {
    title: 'การตั้งค่า Lunari',
    description: 'ฟีเจอร์ที่ปรับแต่งเองของ AIRI รุ่นนี้',
    modules: {
      title: 'โมดูล',
      description: 'ทุกโมดูลปิดอยู่ตั้งแต่แรก โมดูลที่ปิดอยู่จะไม่ทำงานใดๆ',
      configure: 'กำหนดค่า',
    },
    data: {
      'title': 'โฟลเดอร์ข้อมูล',
      'description': 'Lunari เก็บไฟล์ของตัวเองไว้ที่นี่ เช่น เสียงตอบสนอง',
      'open': 'เปิดโฟลเดอร์',
      'open-error': 'ไม่สามารถเปิดโฟลเดอร์ข้อมูลของ Lunari ได้',
    },
  },
  'desktop-pet': {
    'title': 'เพื่อนบนเดสก์ท็อป',
    'description': 'จับตัวละครที่มือ ท้อง ศีรษะ หรือสะโพกเพื่อลากหรือโยน แล้วดูเธอลงบนแถบงาน',
    'coming-soon': 'ตัวเลือกของโมดูลนี้จะมาพร้อมกับระยะแรก ตอนนี้มีเพียงสวิตช์',
  },
} satisfies typeof en
