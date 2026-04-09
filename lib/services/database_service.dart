import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../models/data_models.dart';

class DatabaseService {
  static String _baseUrl = '';
  static String _apiKey = '';

  static Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    _baseUrl = prefs.getString('backendUrl') ?? 'http://192.168.1.100:3000';
    _apiKey = prefs.getString('apiKey') ?? '';
  }

  static Future<Map<String, dynamic>> createSession(String question) async {
    final response = await http.post(
      Uri.parse('$_baseUrl/api/sessions'),
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer $_apiKey',
      },
      body: jsonEncode({
        'question_content': question,
        'subject': 'mathematics',
      }),
    );

    if (response.statusCode == 201) {
      return jsonDecode(response.body);
    } else {
      throw Exception('Failed to create session: ${response.statusCode}');
    }
  }

  static Future<Map<String, dynamic>> updateSessionStep(
      String sessionId, String step, dynamic data) async {
    final response = await http.put(
      Uri.parse('$_baseUrl/api/sessions/$sessionId/step/$step'),
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer $_apiKey',
      },
      body: jsonEncode(data),
    );

    if (response.statusCode == 200) {
      return jsonDecode(response.body);
    } else {
      throw Exception('Failed to update session step: ${response.statusCode}');
    }
  }

  static Future<List<Map<String, dynamic>>> getInteractionRecords(
      String sessionId) async {
    final response = await http.get(
      Uri.parse('$_baseUrl/api/sessions/$sessionId/interactions'),
      headers: {
        'Authorization': 'Bearer $_apiKey',
      },
    );

    if (response.statusCode == 200) {
      return List<Map<String, dynamic>>.from(jsonDecode(response.body));
    } else {
      throw Exception('Failed to get interaction records: ${response.statusCode}');
    }
  }

  static Future<Map<String, dynamic>> getAbilityAssessment(
      String userId, String kpId) async {
    final response = await http.get(
      Uri.parse('$_baseUrl/api/ability/$userId/$kpId'),
      headers: {
        'Authorization': 'Bearer $_apiKey',
      },
    );

    if (response.statusCode == 200) {
      return jsonDecode(response.body);
    } else {
      throw Exception('Failed to get ability assessment: ${response.statusCode}');
    }
  }

  static Future<void> clearAllData() async {
    final response = await http.delete(
      Uri.parse('$_baseUrl/api/data/clear'),
      headers: {
        'Authorization': 'Bearer $_apiKey',
      },
    );

    if (response.statusCode != 200) {
      throw Exception('Failed to clear data: ${response.statusCode}');
    }
  }
}