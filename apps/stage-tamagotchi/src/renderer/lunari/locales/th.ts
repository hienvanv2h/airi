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
    'hint': 'จับที่มือ ท้อง ศีรษะ หรือสะโพกเพื่อลาก คลิกที่ตัวละครเพื่อแสดงแผงควบคุมสักครู่',
    'gravity': {
      title: 'ตกลงเมื่อปล่อย',
      description: 'ตัวละครจะตกลงบนแถบงาน ถ้าปิด จะอยู่ตรงที่ปล่อยไว้',
    },
    'scale': {
      title: 'มาตราส่วน',
      description: 'ขนาดเทียบกับความสูงจริงของโมเดล ที่ 100 % ตัวละครสูง 1.6 ม. จะสูง 300 px',
    },
    'throw-strength': {
      title: 'แรงโยน',
      description: 'ระยะที่ตัวละครลอยไปเมื่อปล่อยขณะยังเหวี่ยงอยู่ 0 คือไม่โยน',
    },
    'show-zones': {
      title: 'แสดงพื้นที่จับ',
      description: 'วาดกล่องที่จับได้ทับบนโมเดล เพื่อตรวจว่าตรงกันหรือไม่',
    },
  },
} satisfies typeof en
