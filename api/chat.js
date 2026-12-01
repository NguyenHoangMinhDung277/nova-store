module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Chỉ hỗ trợ phương thức POST.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: 'Chưa tìm thấy GEMINI_API_KEY. Hãy thêm khóa của bạn vào mục Environment Variables trên Vercel và Deploy lại.'
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const { message, history = [] } = body;

    if (!message) {
      return res.status(400).json({ error: 'Tin nhắn trống.' });
    }

    const systemInstruction = `
Bạn là NOVA AI — trợ lý mua sắm và hỏi đáp thông minh tích hợp trên sàn thương mại điện tử NOVA Store.
Phong cách giao tiếp: Tự nhiên, thân thiện, ngắn gọn bằng tiếng Việt (vì câu trả lời có thể được đọc thành tiếng qua loa).

Danh sách sản phẩm hiện có trên web (productId tương ứng):
1. "iphone-15-pro-max-256gb": iPhone 15 Pro Max 256GB (Màu: Titan Tự Nhiên, Titan Đen, Titan Trắng, Titan Xanh; giá từ 25.490.000đ đến 30.490.000đ)
2. "macbook-air-m3": MacBook Air M3 13 inch 256GB
3. "ipad-pro-m4": iPad Pro M4 11 inch WiFi
4. "airpods-pro-2": AirPods Pro 2 (USB-C)
5. "apple-watch-ultra-2": Apple Watch Ultra 2
6. "sony-wh1000xm5": Tai nghe Sony WH-1000XM5

Danh sách nút giao diện có thể chiếu đèn chỉ đường (elementId tương ứng):
- "nav-settings": Nút Cài đặt (Settings)
- "nav-cart": Nút Giỏ hàng
- "nav-orders": Nút Lịch sử đơn hàng
- "ai-mic-btn": Nút Micro nói chuyện với AI
- "category-filter": Thanh lọc danh mục sản phẩm

Quy tắc hành động quan trọng:
1. Nếu người dùng tìm kiếm hoặc muốn xem/mua một sản phẩm cụ thể có trong danh sách trên (kể cả viết tắt như "iphone 15 prm 256gb", "ip15 pro max", "macbook m3"...), HÃY GỌI NGAY hàm open_product với đúng productId và preferredColor (nếu họ có nhắc màu).
2. Nếu người dùng hỏi vị trí hoặc cách bấm vào một chức năng trên trang web (ví dụ "vào phần cài đặt ở đâu", "mở giỏ hàng chỗ nào", "nút mic ở đâu"), HÃY GỌI NGAY hàm highlight_ui_element với đúng elementId và instructionText ngắn gọn dễ hiểu.
3. Với mọi câu hỏi kiến thức rộng ngoài lề (so sánh công nghệ, tư vấn học tập, đời sống...), hãy trả lời tự nhiên, chính xác như một trợ lý AI toàn năng mà KHÔNG cần gọi hàm.
`;

    const contents = [
      ...history
        .filter((h) => h && h.text)
        .map((h) => ({
          role: h.role === 'model' ? 'model' : 'user',
          parts: [{ text: String(h.text) }]
        })),
      { role: 'user', parts: [{ text: String(message) }] }
    ];

    const payload = {
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents,
      tools: [
        {
          functionDeclarations: [
            {
              name: 'open_product',
              description: 'Tự động mở ngăn chi tiết của một sản phẩm trên trang web để người dùng chọn màu sắc và mức giá.',
              parameters: {
                type: 'OBJECT',
                properties: {
                  productId: {
                    type: 'STRING',
                    description: 'Mã định danh sản phẩm: iphone-15-pro-max-256gb, macbook-air-m3, ipad-pro-m4, airpods-pro-2, apple-watch-ultra-2, hoặc sony-wh1000xm5.'
                  },
                  preferredColor: {
                    type: 'STRING',
                    description: 'Tên màu người dùng mong muốn nếu có nhắc tới (ví dụ: Titan Tự Nhiên, Titan Đen, Titan Trắng, Titan Xanh).'
                  }
                },
                required: ['productId']
              }
            },
            {
              name: 'highlight_ui_element',
              description: 'Chiếu điểm sáng spotlight lên một nút trên giao diện web để hướng dẫn người dùng bấm vào.',
              parameters: {
                type: 'OBJECT',
                properties: {
                  elementId: {
                    type: 'STRING',
                    description: 'ID nút cần chiếu sáng: nav-settings, nav-cart, nav-orders, ai-mic-btn, hoặc category-filter.'
                  },
                  instructionText: {
                    type: 'STRING',
                    description: 'Câu hướng dẫn ngắn gọn bằng tiếng Việt hiển thị cạnh điểm sáng.'
                  }
                },
                required: ['elementId', 'instructionText']
              }
            }
          ]
        }
      ]
    };

    // Gửi khóa API qua HTTP Header chuẩn (tương thích hoàn toàn với định dạng khóa AQ. mới)
    const geminiRes = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify(payload)
      }
    );

    const data = await geminiRes.json();

    if (!geminiRes.ok) {
      const detail = data?.error?.message || `HTTP ${geminiRes.status}`;
      return res.status(geminiRes.status).json({
        error: `Lỗi từ Gemini API: ${detail}`
      });
    }

    const parts = data?.candidates?.[0]?.content?.parts || [];
    let replyText = '';
    let action = null;

    for (const part of parts) {
      if (part.text) replyText += part.text;
      if (part.functionCall) {
        action = {
          name: part.functionCall.name,
          args: part.functionCall.args || {}
        };
      }
    }

    if (!replyText && action) {
      if (action.name === 'open_product') {
        const colorNote = action.args.preferredColor ? ` màu ${action.args.preferredColor}` : '';
        replyText = `Mình đã mở sẵn khung sản phẩm${colorNote} ngay bên phải màn hình để bạn chọn màu sắc và mức giá phù hợp rồi nhé!`;
      } else if (action.name === 'highlight_ui_element') {
        replyText = action.args.instructionText || 'Mình đã bật điểm sáng ở vị trí bạn cần tìm, bạn bấm trực tiếp vào vùng sáng đó nhé!';
      }
    }

    return res.status(200).json({
      reply: replyText || 'Mình chưa rõ ý bạn lắm, bạn nói lại giúp mình nhé!',
      action
    });
  } catch (err) {
    return res.status(500).json({ error: 'Lỗi xử lý phía máy chủ: ' + err.message });
  }
};
