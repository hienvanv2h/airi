import type en from './en'

/** Vietnamese strings of lunari. `satisfies` keeps the keys in step with English. */
export default {
  'settings': {
    title: 'Cài đặt Lunari',
    description: 'Các tính năng tùy biến của bản AIRI này',
    modules: {
      title: 'Module',
      description: 'Mọi module mặc định đều tắt. Module đang tắt thì không chạy gì cả.',
      configure: 'Cấu hình',
    },
    data: {
      'title': 'Thư mục dữ liệu',
      'description': 'Lunari lưu file riêng ở đây, ví dụ âm thanh phản ứng.',
      'open': 'Mở thư mục',
      'open-error': 'Không mở được thư mục dữ liệu của lunari.',
    },
  },
  'desktop-pet': {
    'title': 'Nhân vật trên desktop',
    'description': 'Nắm tay, bụng, đầu hoặc hông nhân vật để kéo, quăng đi và xem nhân vật đáp xuống taskbar.',
    'coming-soon': 'Các tùy chọn của module này sẽ có ở giai đoạn đầu tiên của nó. Hiện tại chỉ có công tắc.',
  },
} satisfies typeof en
