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
    'hint': 'Nắm tay, bụng, đầu hoặc hông để kéo nhân vật. Click vào nhân vật để hiện thanh điều khiển vài giây.',
    'gravity': {
      title: 'Rơi khi thả',
      description: 'Nhân vật rơi xuống taskbar. Tắt thì thả ở đâu đứng ở đó.',
    },
    'scale': {
      title: 'Tỉ lệ',
      description: 'Kích thước theo chiều cao thật của model. Ở 100 %, nhân vật cao 1,6 m sẽ cao 300 px.',
    },
    'foot-sink': {
      title: 'Độ lún chân',
      description: 'Đế giày lún xuống dưới mặt sàn bao nhiêu, để taskbar che một phần đế. Tăng theo tỉ lệ.',
    },
    'throw-strength': {
      title: 'Lực quăng',
      description: 'Độ xa nhân vật bay đi khi nhả chuột lúc tay còn đang vẩy. 0 là không quăng.',
    },
    'sway-strength': {
      title: 'Độ lắc',
      description: 'Mức lắc lư khi bị xách. 0 là đứng yên không lắc.',
    },
    'speech-bubble': {
      title: 'Bong bóng thoại',
      description: 'Hiện lời nhân vật nói trong bong bóng trên đầu.',
    },
    'reaction-volume': {
      title: 'Âm lượng giọng phản ứng',
      description: 'Độ to của giọng câu thoại phản ứng, tách riêng với giọng của AI.',
    },
    'pack': {
      'title': 'Gói kịch bản',
      'description': 'Những gì nhân vật nói khi bị nắm, bị ném hay chạm đất.',
      'built-in': 'Có sẵn (chỉ chữ)',
      'missing': 'Gói không còn: {id}',
    },
    'line-language': {
      'title': 'Ngôn ngữ câu thoại',
      'description': 'Ngôn ngữ của câu thoại nhân vật, tách riêng với ngôn ngữ ứng dụng. Câu trả lời AI vẫn giữ ngôn ngữ của nó.',
      'app': 'Theo ngôn ngữ ứng dụng',
      'follows-pack': 'Theo gói kịch bản đang dùng.',
    },
    'bubble-ai-replies': {
      title: 'Câu trả lời AI trong bong bóng',
      description: 'Bong bóng hiện cả câu trả lời của AI, từng câu một.',
    },
    'reset': {
      title: 'Khôi phục mặc định',
      description: 'Đưa mọi tùy chọn trên trang này về như ban đầu. Công tắc bật/tắt module giữ nguyên.',
      button: 'Khôi phục mặc định',
      confirm: 'Khôi phục',
      cancel: 'Hủy',
    },
    'show-zones': {
      title: 'Hiện vùng nắm',
      description: 'Vẽ các hộp nắm được lên model, để kiểm tra có khớp không.',
    },
  },
} satisfies typeof en
