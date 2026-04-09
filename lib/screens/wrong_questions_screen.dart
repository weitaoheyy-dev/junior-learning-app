import 'package:flutter/material.dart';
import '../services/api_service.dart';
import '../services/config_service.dart';

class WrongQuestionsScreen extends StatefulWidget {
  const WrongQuestionsScreen({super.key});

  @override
  State<WrongQuestionsScreen> createState() => _WrongQuestionsScreenState();
}

class _WrongQuestionsScreenState extends State<WrongQuestionsScreen> {
  List<dynamic> _wrongQuestions = [];
  bool _isLoading = true;
  String _selectedSubject = 'all';

  @override
  void initState() {
    super.initState();
    _loadWrongQuestions();
  }

  Future<void> _loadWrongQuestions() async {
    setState(() => _isLoading = true);

    try {
      final config = await ConfigService.getConfig();
      final userId = config['userId']?.toString() ?? '1';

      final result = await ApiService.getWrongQuestions(userId);

      if (result['success'] == true) {
        setState(() {
          _wrongQuestions = result['data']['wrongQuestions'] ?? [];
        });
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('加载错题失败: $e')),
        );
      }
    } finally {
      setState(() => _isLoading = false);
    }
  }

  List<dynamic> get _filteredQuestions {
    if (_selectedSubject == 'all') return _wrongQuestions;
    return _wrongQuestions
        .where((q) => q['subject'] == _selectedSubject)
        .toList();
  }

  Color _getSubjectColor(String? subject) {
    switch (subject) {
      case 'mathematics':
        return Colors.blue;
      case 'english':
        return Colors.green;
      case 'chinese':
        return Colors.orange;
      case 'history':
        return Colors.purple;
      case 'politics':
        return Colors.red;
      default:
        return Colors.grey;
    }
  }

  String _getSubjectName(String? subject) {
    switch (subject) {
      case 'mathematics':
        return '数学';
      case 'english':
        return '英语';
      case 'chinese':
        return '语文';
      case 'history':
        return '历史';
      case 'politics':
        return '道法';
      default:
        return '其他';
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('错题本'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _loadWrongQuestions,
          ),
        ],
      ),
      body: Column(
        children: [
          // 学科筛选
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.all(8),
            child: Row(
              children: [
                _buildFilterChip('全部', 'all'),
                _buildFilterChip('数学', 'mathematics'),
                _buildFilterChip('英语', 'english'),
                _buildFilterChip('语文', 'chinese'),
                _buildFilterChip('历史', 'history'),
                _buildFilterChip('道法', 'politics'),
              ],
            ),
          ),

          // 错题列表
          Expanded(
            child: _isLoading
                ? const Center(child: CircularProgressIndicator())
                : _filteredQuestions.isEmpty
                    ? Center(
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(
                              Icons.check_circle_outline,
                              size: 64,
                              color: Colors.green[300],
                            ),
                            const SizedBox(height: 16),
                            Text(
                              '暂无错题',
                              style: TextStyle(
                                fontSize: 18,
                                color: Colors.grey[600],
                              ),
                            ),
                            const SizedBox(height: 8),
                            Text(
                              '完成学习后，错题会自动收集到这里',
                              style: TextStyle(
                                fontSize: 14,
                                color: Colors.grey[500],
                              ),
                            ),
                          ],
                        ),
                      )
                    : ListView.builder(
                        itemCount: _filteredQuestions.length,
                        itemBuilder: (context, index) {
                          final question = _filteredQuestions[index];
                          return _buildQuestionCard(question);
                        },
                      ),
          ),
        ],
      ),
    );
  }

  Widget _buildFilterChip(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 4),
      child: FilterChip(
        label: Text(label),
        selected: _selectedSubject == value,
        onSelected: (selected) {
          setState(() => _selectedSubject = value);
        },
      ),
    );
  }

  Widget _buildQuestionCard(Map<String, dynamic> question) {
    final subject = question['subject'] ?? 'other';
    final masteryLevel = question['mastery_level'] ?? 'unmastered';

    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: _getSubjectColor(subject).withOpacity(0.1),
                    borderRadius: BorderRadius.circular(4),
                  ),
                  child: Text(
                    _getSubjectName(subject),
                    style: TextStyle(
                      color: _getSubjectColor(subject),
                      fontSize: 12,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: masteryLevel == 'unmastered'
                        ? Colors.red.withOpacity(0.1)
                        : Colors.orange.withOpacity(0.1),
                    borderRadius: BorderRadius.circular(4),
                  ),
                  child: Text(
                    masteryLevel == 'unmastered' ? '未掌握' : '复习中',
                    style: TextStyle(
                      color: masteryLevel == 'unmastered'
                          ? Colors.red
                          : Colors.orange,
                      fontSize: 12,
                    ),
                  ),
                ),
                const Spacer(),
                Text(
                  '复习${question['review_count'] ?? 0}次',
                  style: TextStyle(
                    color: Colors.grey[600],
                    fontSize: 12,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Text(
              question['question_content'] ?? '暂无内容',
              style: const TextStyle(fontSize: 16),
              maxLines: 3,
              overflow: TextOverflow.ellipsis,
            ),
            if (question['kp_name'] != null) ...[
              const SizedBox(height: 8),
              Text(
                '知识点: ${question['kp_name']}',
                style: TextStyle(
                  color: Colors.grey[600],
                  fontSize: 14,
                ),
              ),
            ],
            if (question['next_review_date'] != null) ...[
              const SizedBox(height: 8),
              Row(
                children: [
                  Icon(Icons.schedule, size: 16, color: Colors.grey[500]),
                  const SizedBox(width: 4),
                  Text(
                    '下次复习: ${question['next_review_date']}',
                    style: TextStyle(
                      color: Colors.grey[500],
                      fontSize: 12,
                    ),
                  ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}
