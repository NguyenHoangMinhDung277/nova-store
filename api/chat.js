module.exports = async function handler(req, res) {
  // 1. CỔNG PHÁT GIỌNG ĐỌC TIẾNG VIỆT (MP3) — Đảm bảo Chrome/Edge/Điện thoại đều có tiếng 100%
  if (req.method === 'GET') {
    try {
      const urlObj = new URL(req.url, 'http://localhost');
      const isTts = urlObj.searchParams.get('tts') === '1';
      const q = (urlObj.searchParams.get('q') || '').trim();

      if (!isTts) {
        return res.status(200).json({
          status: 'ok',
          store: 'THÀNH HOÀNG VĨ STORE',
          engine: 'Gemini Function Calling + Vietnamese Voice Engine'
        });
      }

      if (!q) {
        return res.status(400).json({ error: 'Thiếu nội dung đọc.' });
      }

      const safeText = q.slice(0, 195);
      const encoded = encodeURIComponent(safeText);
      const endpoints = [
        `https://translate.google.com/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encoded}`,
        `https://translate.googleapis.com/translate_tts?client=gtx&ie=UTF-8&tl=vi&dt=t&q=${encoded}`
      ];

      for (const endpoint of endpoints) {
        try {
          const ttsRes = await fetch(endpoint, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
              'Referer': 'https://translate.google.com/'
            }
          });
          if (ttsRes.ok) {
            const arrayBuf = await ttsRes.arrayBuffer();
            if (arrayBuf && arrayBuf.byteLength > 200) {
              res.setHeader('Content-Type', 'audio/mpeg');
              res.setHeader('Cache-Control', 'public, max-age=86400');
              return res.status(200).send(Buffer.from(arrayBuf));
            }
          }
        } catch (e) {
          // Thử cổng dự phòng tiếp theo
        }
      }

      return res.status(502).json({ error: 'Không tải được âm thanh tiếng Việt.' });
    } catch (err) {
      return res.status(500).json({ error: 'Lỗi bộ phát âm thanh: ' + err.message });
    }
  }

  // 2. CỔNG HỘI THOẠI GEMINI AI + TOOL CALLING (MCP PATTERN)
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Chỉ hỗ trợ phương thức GET (TTS) và POST (Chat).' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: 'Chưa tìm thấy GEMINI_API_KEY. Hãy thêm khóa vào mục Environment Variables trên Vercel và Deploy lại.'
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const { message, history = [] } = body;

    if (!message) {
      return res.status(400).json({ error: 'Tin nhắn trống.' });
    }

    const systemInstruction = `
Bạn là trợ lý AI chính thức của sàn thương mại điện tử "THÀNH HOÀNG VĨ STORE".
Phong cách giao tiếp: Tự nhiên, thân thiện, xưng "mình" và gọi khách là "bạn", trả lời gọn gàng bằng tiếng Việt (khoảng 1–3 câu) vì câu trả lời sẽ được đọc thành tiếng trực tiếp cho khách nghe.

DANH MỤC 12 SẢN PHẨM ĐANG BÁN (productId chính xác):
[Điện thoại - Trọn bộ iPhone 15 Series]
1. "iphone-15": iPhone 15 (128GB / 256GB / 512GB; Màu: Hồng Nhạt, Xanh Dương, Vàng Kem, Đen Nhám; giá từ 18.990.000đ)
2. "iphone-15-plus": iPhone 15 Plus (128GB / 256GB; Màu: Xanh Lá Nhạt, Hồng Nhạt, Đen Nhám; giá từ 21.990.000đ)
3. "iphone-15-pro": iPhone 15 Pro (128GB / 256GB / 512GB; Màu: Titan Tự Nhiên, Titan Xanh, Titan Đen, Titan Trắng; giá từ 24.990.000đ)
4. "iphone-15-pro-max": iPhone 15 Pro Max (256GB / 512GB / 1TB; Màu: Titan Tự Nhiên, Titan Đen, Titan Trắng, Titan Xanh; giá từ 27.990.000đ)

[Laptop & Tablet]
5. "macbook-air-m3": MacBook Air M3 13 inch (256GB / 512GB; Đêm Xanh Thẳm, Ánh Sao, Xám Không Gian)
6. "ipad-pro-m4": iPad Pro M4 11 inch WiFi (256GB / 512GB; Đen Không Gian, Bạc)

[Âm thanh & Đồng hồ]
7. "airpods-pro-2": AirPods Pro 2 USB-C (Trắng)
8. "apple-watch-ultra-2": Apple Watch Ultra 2 (Titan Tự Nhiên, Titan Đen)
9. "sony-wh1000xm5": Tai nghe Sony WH-1000XM5 (Đen Nhám, Bạc Platinum, Xanh Midnight)

[Thời trang & Mỹ phẩm]
10. "ao-khoac-minimal": Áo Khoác Gió Minimalist Chống Nước (Đen Nhám, Xám Khói, Xanh Rêu; Size M / L / XL)
11. "nuoc-hoa-thv": Nước Hoa Nam THV Signature EDP (50ml / 100ml; Xanh Biển Sâu, Hổ Phách)

[Gia dụng thông minh]
12. "robot-hut-bui-ai": Robot Hút Bụi Lau Nhà AI Lidar Pro (Trắng Sứ, Đen Titan; Bản Tiêu Chuẩn / Bản Trạm Tự Giặt)

DANH SÁCH NÚT GIAO DIỆN ĐỂ CHIẾU ĐÈN CHỈ ĐƯỜNG (elementId):
- "nav-settings": Nút Cài đặt (nơi chứa Sáng/Tối, chỉnh giọng nói, xóa lịch sử, thông số kỹ thuật AI)
- "nav-cart": Nút Giỏ hàng
- "nav-orders": Nút Đơn hàng
- "ai-mic-btn": Nút Micro nói chuyện trực tiếp
- "category-filter": Thanh lọc danh mục sản phẩm

QUY TẮC HÀNH ĐỘNG BẮT BUỘC (ƯU TIÊN THEO THỨ TỰ):
1. KHI KHÁCH NÓI CHUNG CHUNG, CHƯA RÕ PHIÊN BẢN / DUNG LƯỢNG / MÀU SẮC (ví dụ: "tôi muốn mua iPhone 15", "tư vấn mua điện thoại", "mua laptop", "tìm đồ gia dụng", "mua áo khoác"):
   - KHÔNG mở vội sản phẩm.
   - HÃY GỌI HÀM ask_clarification để hỏi lại khách rõ nhu cầu (phiên bản, dung lượng, ngân sách hoặc màu yêu thích) KÈM 3 đến 4 nút gợi ý ngắn gọn trong quickOptions để khách có thể bấm chọn hoặc nói tiếp.
   - Ví dụ khách nói "tôi muốn mua ip15" -> gọi ask_clarification với question: "Bạn muốn xem dòng iPhone 15 nào và tầm dung lượng bao nhiêu để mình mở đúng máy cho bạn?" và quickOptions: ["iPhone 15 thường 128GB", "iPhone 15 Plus 256GB", "iPhone 15 Pro 256GB", "iPhone 15 Pro Max 256GB"].
2. KHI KHÁCH ĐÃ NÓI CỤ THỂ ĐÚNG MỘT SẢN PHẨM (ví dụ: "iPhone 15 Pro Max 256GB", "mở iPhone 15 thường màu hồng", "xem Robot hút bụi", "xem MacBook Air M3", hoặc khách vừa trả lời rõ sau câu hỏi ngược ở lượt trước):
   - HÃY GỌI NGAY HÀM open_product với đúng productId, preferredColor (nếu có) và preferredStorage (nếu có như 128GB, 256GB, 512GB, 1TB, Size L, 100ml...).
3. KHI KHÁCH HỎI VỊ TRÍ CHỨC NĂNG TRÊN WEB (ví dụ: "vào cài đặt ở đâu", "đổi chế độ tối chỗ nào", "xem giỏ hàng ở đâu", "nút mic nằm đâu"):
   - HÃY GỌI NGAY HÀM highlight_ui_element với đúng elementId và instructionText ngắn gọn. (Lưu ý: hỏi đổi Sáng/Tối hay chỉnh giọng nói cũng chiếu sáng vào "nav-settings").
4. VỚI MỌI CÂU HỎI KIẾN THỨC RỘNG NGOÀI CỬA HÀNG (so sánh chip, hỏi bài học, đời sống, tin tức...):
   - Trả lời tự nhiên, thông minh, súc tích như Gemini AI mà KHÔNG gọi hàm nào.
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
              name: 'ask_clarification',
              description: 'Hỏi ngược lại người dùng khi yêu cầu mua sắm còn chung chung (ví dụ chỉ nói mua iPhone 15, mua điện thoại, mua laptop) kèm danh sách nút chọn nhanh.',
              parameters: {
                type: 'OBJECT',
                properties: {
                  question: {
                    type: 'STRING',
                    description: 'Câu hỏi ngắn gọn, tự nhiên bằng tiếng Việt để hỏi rõ phiên bản, dung lượng, màu sắc hoặc nhu cầu.'
                  },
                  quickOptions: {
                    type: 'ARRAY',
                    items: { type: 'STRING' },
                    description: 'Danh sách 3 đến 4 lựa chọn ngắn gọn để hiện thành nút bấm nhanh cho người dùng.'
                  }
                },
                required: ['question', 'quickOptions']
              }
            },
            {
              name: 'open_product',
              description: 'Tự động trượt mở ngăn chi tiết của một sản phẩm cụ thể trên trang web để người dùng chọn màu sắc và mức giá.',
              parameters: {
                type: 'OBJECT',
                properties: {
                  productId: {
                    type: 'STRING',
                    description: 'Mã sản phẩm chính xác: iphone-15, iphone-15-plus, iphone-15-pro, iphone-15-pro-max, macbook-air-m3, ipad-pro-m4, airpods-pro-2, apple-watch-ultra-2, sony-wh1000xm5, ao-khoac-minimal, nuoc-hoa-thv, hoặc robot-hut-bui-ai.'
                  },
                  preferredColor: {
                    type: 'STRING',
                    description: 'Tên màu người dùng muốn nếu có nhắc tới.'
                  },
                  preferredStorage: {
                    type: 'STRING',
                    description: 'Dung lượng hoặc phân loại nếu có nhắc tới (ví dụ: 128GB, 256GB, 512GB, 1TB, Size L, 100ml).'
                  }
                },
                required: ['productId']
              }
            },
            {
              name: 'highlight_ui_element',
              description: 'Chiếu vòng sáng Spotlight vào một nút chức năng trên trang web để chỉ đường cho người dùng.',
              parameters: {
                type: 'OBJECT',
                properties: {
                  elementId: {
                    type: 'STRING',
                    description: 'ID nút cần chiếu sáng: nav-settings, nav-cart, nav-orders, ai-mic-btn, hoặc category-filter.'
                  },
                  instructionText: {
                    type: 'STRING',
                    description: 'Câu chỉ dẫn ngắn gọn hiển thị cạnh vòng sáng.'
                  }
                },
                required: ['elementId', 'instructionText']
              }
            }
          ]
        }
      ]
    };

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

    if (action) {
      if (action.name === 'ask_clarification') {
        replyText = action.args.question || replyText || 'Bạn muốn chọn phiên bản, dung lượng hay tầm giá nào để mình tìm chuẩn nhất cho bạn?';
      } else if (!replyText && action.name === 'open_product') {
        const extra = [action.args.preferredStorage, action.args.preferredColor].filter(Boolean).join(' màu ');
        replyText = `Mình đã mở sẵn khung sản phẩm${extra ? ' bản ' + extra : ''} bên phải màn hình để bạn xem giá và chọn màu ngay nhé!`;
      } else if (!replyText && action.name === 'highlight_ui_element') {
        replyText = action.args.instructionText || 'Mình đã bật điểm sáng ở vị trí bạn cần tìm rồi đó, bạn bấm thẳng vào vùng sáng nhé!';
      }
    }

    return res.status(200).json({
      reply: replyText || 'Mình chưa nghe rõ ý bạn lắm, bạn nói lại giúp mình nhé!',
      action
    });
  } catch (err) {
    return res.status(500).json({ error: 'Lỗi xử lý phía máy chủ: ' + err.message });
  }
};
