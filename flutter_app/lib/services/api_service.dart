import 'dart:convert';
import 'dart:io';
import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';
import 'config_service.dart';

class ApiService {
  // 获取后端URL
  static Future<String> get baseUrl async {
    final config = await ConfigService.getConfig();
    return config['backendUrl'] ?? 'http://192.168.1.100:3000';
  }

  // 测试连接
  static Future<Map<String, dynamic>> testConnection() async {
    try {
      final url = await baseUrl;
      final response = await http
          .get(
            Uri.parse('$url/api/config/test'),
          )
          .timeout(const Duration(seconds: 5));

      if (response.statusCode == 200) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '连接失败: ${response.statusCode}'};
    } catch (e) {
      return {'success': false, 'message': '连接错误: $e'};
    }
  }

  // 创建用户
  static Future<Map<String, dynamic>> createUser(String name) async {
    try {
      final url = await baseUrl;
      final response = await http.post(
        Uri.parse('$url/api/users'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({'studentName': name}),
      );

      if (response.statusCode == 200 || response.statusCode == 201) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '创建用户失败'};
    } catch (e) {
      return {'success': false, 'message': '错误: $e'};
    }
  }

  // 创建会话
  static Future<Map<String, dynamic>> createSession(
      String userId, String question,
      {String subject = 'mathematics'}) async {
    try {
      final url = await baseUrl;
      final response = await http.post(
        Uri.parse('$url/api/sessions'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'userId': int.parse(userId),
          'questionContent': question,
          'subject': subject,
        }),
      );

      if (response.statusCode == 200 || response.statusCode == 201) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '创建会话失败'};
    } catch (e) {
      return {'success': false, 'message': '错误: $e'};
    }
  }

  // 更新会话步骤
  static Future<Map<String, dynamic>> updateSessionStep(
      String sessionId, String step) async {
    try {
      final url = await baseUrl;
      final response = await http.put(
        Uri.parse('$url/api/sessions/$sessionId/step/$step'),
        headers: {'Content-Type': 'application/json'},
      );

      if (response.statusCode == 200) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '更新步骤失败'};
    } catch (e) {
      return {'success': false, 'message': '错误: $e'};
    }
  }

  // 获取AI响应
  static Future<Map<String, dynamic>> getAiResponse(
      String sessionId, String step, Map<String, dynamic> context) async {
    try {
      final url = await baseUrl;
      final response = await http.post(
        Uri.parse('$url/api/volcano/$sessionId/next-step'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'step': step,
          'context': context,
        }),
      );

      if (response.statusCode == 200) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '获取AI响应失败'};
    } catch (e) {
      return {'success': false, 'message': '错误: $e'};
    }
  }

  // 获取用户能力评估
  static Future<Map<String, dynamic>> getUserAbility(String userId) async {
    try {
      final url = await baseUrl;
      final response = await http.get(
        Uri.parse('$url/api/ability/user/$userId'),
      );

      if (response.statusCode == 200) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '获取能力数据失败'};
    } catch (e) {
      return {'success': false, 'message': '错误: $e'};
    }
  }

  // 获取错题列表
  static Future<Map<String, dynamic>> getWrongQuestions(String userId) async {
    try {
      final url = await baseUrl;
      final response = await http.get(
        Uri.parse('$url/api/wrong-questions/user/$userId'),
      );

      if (response.statusCode == 200) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '获取错题失败'};
    } catch (e) {
      return {'success': false, 'message': '错误: $e'};
    }
  }

  // 获取今日复习
  static Future<Map<String, dynamic>> getTodayReview(String userId) async {
    try {
      final url = await baseUrl;
      final response = await http.get(
        Uri.parse('$url/api/wrong-questions/review/today/$userId'),
      );

      if (response.statusCode == 200) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '获取复习内容失败'};
    } catch (e) {
      return {'success': false, 'message': '错误: $e'};
    }
  }

  // 获取学习计划
  static Future<Map<String, dynamic>> getStudyPlans(String userId) async {
    try {
      final url = await baseUrl;
      final response = await http.get(
        Uri.parse('$url/api/study-plan/user/$userId'),
      );

      if (response.statusCode == 200) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '获取学习计划失败'};
    } catch (e) {
      return {'success': false, 'message': '错误: $e'};
    }
  }

  // 创建学习计划
  static Future<Map<String, dynamic>> createStudyPlan(
      String userId, String name, int duration) async {
    try {
      final url = await baseUrl;
      final response = await http.post(
        Uri.parse('$url/api/study-plan'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'userId': int.parse(userId),
          'planName': name,
          'durationMinutes': duration,
        }),
      );

      if (response.statusCode == 200 || response.statusCode == 201) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '创建计划失败'};
    } catch (e) {
      return {'success': false, 'message': '错误: $e'};
    }
  }

  // 添加错题到错题本
  static Future<Map<String, dynamic>> addWrongQuestion(
      String sessionId, String userId,
      {String? errorType}) async {
    try {
      final url = await baseUrl;
      final response = await http.post(
        Uri.parse('$url/api/wrong-questions'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'sessionId': int.parse(sessionId),
          'userId': int.parse(userId),
          'errorType': errorType ?? '未分类',
        }),
      );

      if (response.statusCode == 200 || response.statusCode == 201) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '添加错题失败'};
    } catch (e) {
      return {'success': false, 'message': '错误: $e'};
    }
  }

  // 获取学情画像
  static Future<Map<String, dynamic>> getLearningProfile(String userId) async {
    try {
      final url = await baseUrl;
      final response = await http.get(
        Uri.parse('$url/api/learning-profile/radar/$userId'),
      );

      if (response.statusCode == 200) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '获取学情画像失败'};
    } catch (e) {
      return {'success': false, 'message': '错误: $e'};
    }
  }

  // 获取成长预警
  static Future<Map<String, dynamic>> getWarnings(String userId) async {
    try {
      final url = await baseUrl;
      final response = await http.get(
        Uri.parse('$url/api/learning-profile/warnings/$userId'),
      );

      if (response.statusCode == 200) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '获取预警失败'};
    } catch (e) {
      return {'success': false, 'message': '错误: $e'};
    }
  }

  // 家长验证密码
  static Future<Map<String, dynamic>> verifyParentPassword(
      String password) async {
    try {
      final url = await baseUrl;
      final response = await http.post(
        Uri.parse('$url/api/parent/verify'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({'password': password}),
      );

      if (response.statusCode == 200) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '密码验证失败'};
    } catch (e) {
      return {'success': false, 'message': '错误: $e'};
    }
  }

  // 获取家长今日报告
  static Future<Map<String, dynamic>> getParentTodayReport(
      String userId, String password) async {
    try {
      final url = await baseUrl;
      final response = await http.get(
        Uri.parse('$url/api/parent/today/$userId'),
        headers: {'parentPassword': password},
      );

      if (response.statusCode == 200) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '获取报告失败'};
    } catch (e) {
      return {'success': false, 'message': '错误: $e'};
    }
  }

  // 获取几何模型列表
  static Future<Map<String, dynamic>> getGeometryModels() async {
    try {
      final url = await baseUrl;
      final response = await http.get(
        Uri.parse('$url/api/geometry-models'),
      );

      if (response.statusCode == 200) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '获取几何模型失败'};
    } catch (e) {
      return {'success': false, 'message': '错误: $e'};
    }
  }

  // 获取知识点列表
  static Future<Map<String, dynamic>> getKnowledgePoints(String subject) async {
    try {
      final url = await baseUrl;
      final response = await http.get(
        Uri.parse('$url/api/models/knowledge-points?subject=$subject'),
      );

      if (response.statusCode == 200) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '获取知识点失败'};
    } catch (e) {
      return {'success': false, 'message': '错误: $e'};
    }
  }

  // 获取所有用户列表（多用户切换）
  static Future<Map<String, dynamic>> getAllUsers() async {
    try {
      final url = await baseUrl;
      final response = await http.get(
        Uri.parse('$url/api/multi-user'),
      );

      if (response.statusCode == 200) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '获取用户列表失败'};
    } catch (e) {
      return {'success': false, 'message': '错误: $e'};
    }
  }

  // 切换当前用户
  static Future<void> switchUser(String userId) async {
    final config = await ConfigService.getConfig();
    config['userId'] = int.parse(userId);
    await ConfigService.saveConfig(config);
  }

  // 获取英语知识点
  static Future<Map<String, dynamic>> getEnglishKnowledgePoints() async {
    try {
      final url = await baseUrl;
      final response = await http.get(
        Uri.parse('$url/api/english/knowledge-points'),
      );

      if (response.statusCode == 200) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '获取英语知识点失败'};
    } catch (e) {
      return {'success': false, 'message': '错误: $e'};
    }
  }

  // 获取语文阅读公式
  static Future<Map<String, dynamic>> getChineseReadingFormulas() async {
    try {
      final url = await baseUrl;
      final response = await http.get(
        Uri.parse('$url/api/chinese/reading-formulas'),
      );

      if (response.statusCode == 200) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '获取阅读公式失败'};
    } catch (e) {
      return {'success': false, 'message': '错误: $e'};
    }
  }

  // 文件上传API
  static Future<Map<String, dynamic>> uploadFile(
    String filePath,
    String fileName, {
    String? sessionId,
    String? userId,
  }) async {
    try {
      final url = await baseUrl;
      final uri = Uri.parse('$url/api/upload');

      final file = File(filePath);
      if (!await file.exists()) {
        return {'success': false, 'message': '文件不存在'};
      }

      final fileSize = await file.length();
      if (fileSize > 50 * 1024 * 1024) {
        return {'success': false, 'message': '文件大小不能超过50MB'};
      }

      final bytes = await file.readAsBytes();
      final extension = fileName.split('.').last.toLowerCase();

      final request = http.MultipartRequest('POST', uri);
      request.files.add(http.MultipartFile.fromBytes(
        'file',
        bytes,
        filename: fileName,
        contentType: _getMediaType(extension),
      ));

      if (sessionId != null) request.fields['sessionId'] = sessionId;
      if (userId != null) request.fields['userId'] = userId;
      request.fields['fileName'] = fileName;

      final streamedResponse = await request.send().timeout(
            const Duration(minutes: 5),
            onTimeout: () => throw Exception('上传超时'),
          );

      final response = await http.Response.fromStream(streamedResponse);

      if (response.statusCode == 200 || response.statusCode == 201) {
        return jsonDecode(response.body);
      }
      return {'success': false, 'message': '上传失败: ${response.statusCode}'};
    } catch (e) {
      return {'success': false, 'message': '上传错误: $e'};
    }
  }

  static MediaType _getMediaType(String extension) {
    switch (extension) {
      case 'jpg':
      case 'jpeg':
        return MediaType('image', 'jpeg');
      case 'png':
        return MediaType('image', 'png');
      case 'bmp':
        return MediaType('image', 'bmp');
      case 'webp':
        return MediaType('image', 'webp');
      case 'pdf':
        return MediaType('application', 'pdf');
      case 'doc':
        return MediaType('application', 'msword');
      case 'docx':
        return MediaType('application',
            'vnd.openxmlformats-officedocument.wordprocessingml.document');
      case 'xls':
        return MediaType('application', 'vnd.ms-excel');
      case 'xlsx':
        return MediaType('application',
            'vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      case 'ppt':
        return MediaType('application', 'vnd.ms-powerpoint');
      case 'pptx':
        return MediaType('application',
            'vnd.openxmlformats-officedocument.presentationml.presentation');
      case 'txt':
        return MediaType('text', 'plain');
      default:
        return MediaType('application', 'octet-stream');
    }
  }
}
