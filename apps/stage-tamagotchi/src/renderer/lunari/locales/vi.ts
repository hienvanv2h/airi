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
    'scenarios': {
      'title': 'Kịch bản',
      'description': 'Những gì nhân vật nói khi bị nắm, bị ném hay chạm đất. Sửa là tự lưu, gói đang dùng nạp lại ngay.',
      'open': 'Soạn kịch bản',
      'editing': 'Gói',
      'use': 'Dùng gói này',
      'in-use': 'Đang dùng',
      'duplicate': 'Nhân bản',
      'create': 'Tạo mới',
      'copy-name': '{name} (bản sao)',
      'new-name': 'Gói mới',
      'name': 'Tên',
      'language': 'Ngôn ngữ câu thoại',
      'cooldown': 'Nghỉ (ms)',
      'cooldown-help': 'Sau khi nhân vật nói ở tình huống này, nhân vật im lặng ở đây trong khoảng thời gian này, để nắm liên tục không lặp câu mỗi lần. Nét mặt vẫn đổi. 0 là lần nào cũng nói.',
      'line-placeholder': 'Câu nhân vật nói',
      'weight': 'Trọng số: câu có trọng số cao hơn được chọn nhiều hơn',
      'preview': 'Diễn thử trên nhân vật',
      'delete-line': 'Xóa câu',
      'add-line': 'Thêm câu',
      'no-lines': 'Chưa có câu: nhân vật im lặng ở đây.',
      'remove': { button: 'Xóa', confirm: 'Xóa', cancel: 'Hủy' },
      'read-only': { title: 'Gói có sẵn chỉ đọc', description: 'Nhân bản thành gói của mình rồi sửa bản đó.' },
      'save': { saved: 'Đã lưu hết.', pending: 'Sắp lưu…', saving: 'Đang lưu…', error: 'Không lưu được: {error}' },
      'warning': { 'empty': 'Câu trống không được lưu.', 'too-long': 'Dài quá 300 ký tự: chưa được lưu.' },
      'triggers': {
        'grab-hand': { title: 'Nắm tay hoặc thân', description: 'Bị xách lên bằng cánh tay, bàn tay hoặc thân.' },
        'grab-head': { title: 'Nắm đầu', description: 'Bị xách lên bằng đầu.' },
        'grab-hips-shy': { title: 'Nắm hông, ngại', description: 'Bị xách lên bằng hông. Hay gặp ở mấy lần đầu.' },
        'grab-hips-angry': { title: 'Nắm hông, khó chịu', description: 'Lại bị xách bằng hông. Mỗi lần dễ gặp hơn, đến khi một phút không ai nắm hông.' },
        'grab-spam': { title: 'Nắm quá nhiều', description: 'Lần nắm thứ năm trong 20 giây: nhân vật giận thật.' },
        'grab-spam-short': { title: 'Nắm lúc đang giận', description: 'Mỗi lần nắm trong 5 giây sau đó. Nên để câu ngắn.' },
        'throw': { title: 'Bị ném', description: 'Bị thả ra khi chuột còn đang vẩy nhanh.' },
        'land-soft': { title: 'Tiếp đất nhẹ sau khi bị ném', description: 'Chạm đất sau một cú ném nhẹ. Không nắm được cho đến khi nói xong.' },
        'land-hard': { title: 'Tiếp đất mạnh sau khi bị ném', description: 'Chạm đất sau một cú ném mạnh. Không nắm được cho đến khi nói xong.' },
      },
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
