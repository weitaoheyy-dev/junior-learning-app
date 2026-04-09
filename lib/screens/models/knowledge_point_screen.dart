import 'package:flutter/material.dart';
import '../../services/api_service.dart';
import '../../services/config_service.dart';

class KnowledgePointScreen extends StatefulWidget {
  const KnowledgePointScreen({super.key});

  @override
  State<KnowledgePointScreen> createState() => _KnowledgePointScreenState();
}

class _KnowledgePointScreenState extends State<KnowledgePointScreen> {
  String _selectedSubject = 'mathematics';
  List<dynamic> _knowledgePoints = [];
  bool _isLoading = false;

  final Map<String, Map<String, dynamic>> _subjects = {
    'mathematics': {
      'name': '数学',
      'icon': Icons.calculate,
      'color': Colors.blue
    },
    'english': {'name': '英语', 'icon': Icons.language, 'color': Colors.green},
    'chinese': {'name': '语文', 'icon': Icons.menu_book, 'color': Colors.orange},
    'history': {
      'name': '历史',
      'icon': Icons.history_edu,
      'color': Colors.purple
    },
    'politics': {'name': '道法', 'icon': Icons.gavel, 'color': Colors.red},
  };

  @override
  void initState() {
    super.initState();
    _loadKnowledgePoints();
  }

  Future<void> _loadKnowledgePoints() async {
    setState(() => _isLoading = true);
    try {
      final config = await ConfigService.getConfig();
      final userId = config['userId']?.toString() ?? '1';

      final result = await ApiService.getKnowledgePoints(_selectedSubject);
      if (result['success'] == true && mounted) {
        setState(() {
          _knowledgePoints = result['data'] ?? [];
        });
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('加载失败: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('知识要点'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _loadKnowledgePoints,
          ),
        ],
      ),
      body: Column(
        children: [
          _buildSubjectSelector(),
          Expanded(child: _buildContent()),
        ],
      ),
    );
  }

  Widget _buildSubjectSelector() {
    return Container(
      height: 60,
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: ListView.builder(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 8),
        itemCount: _subjects.length,
        itemBuilder: (context, index) {
          final entry = _subjects.entries.toList()[index];
          final isSelected = entry.key == _selectedSubject;
          return Padding(
            padding: const EdgeInsets.symmetric(horizontal: 4),
            child: ChoiceChip(
              label: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    entry.value['icon'],
                    size: 18,
                    color: isSelected ? Colors.white : entry.value['color'],
                  ),
                  const SizedBox(width: 4),
                  Text(entry.value['name']),
                ],
              ),
              selected: isSelected,
              selectedColor: entry.value['color'],
              onSelected: (selected) {
                if (selected) {
                  setState(() => _selectedSubject = entry.key);
                  _loadKnowledgePoints();
                }
              },
            ),
          );
        },
      ),
    );
  }

  Widget _buildContent() {
    if (_isLoading) {
      return const Center(child: CircularProgressIndicator());
    }

    if (_knowledgePoints.isEmpty) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(Icons.school_outlined, size: 64, color: Colors.grey[400]),
            const SizedBox(height: 16),
            Text(
              '暂无知识点数据',
              style: TextStyle(color: Colors.grey[600], fontSize: 16),
            ),
          ],
        ),
      );
    }

    return ListView.builder(
      padding: const EdgeInsets.all(16),
      itemCount: _knowledgePoints.length,
      itemBuilder: (context, index) {
        final kp = _knowledgePoints[index];
        return Card(
          margin: const EdgeInsets.only(bottom: 12),
          child: ListTile(
            leading: CircleAvatar(
              backgroundColor:
                  Theme.of(context).primaryColor.withValues(alpha: 0.1),
              child: Text(
                '${index + 1}',
                style: TextStyle(
                  color: Theme.of(context).primaryColor,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ),
            title: Text(
              kp['kp_name'] ?? '未知',
              style: const TextStyle(fontWeight: FontWeight.bold),
            ),
            subtitle: Text(kp['chapter'] ?? ''),
            trailing: const Icon(Icons.chevron_right),
            onTap: () {
              showModalBottomSheet(
                context: context,
                builder: (context) => _buildKPDetail(kp),
              );
            },
          ),
        );
      },
    );
  }

  Widget _buildKPDetail(dynamic kp) {
    return Container(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            kp['kp_name'] ?? '知识点详情',
            style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
          ),
          const SizedBox(height: 16),
          Text('章节: ${kp['chapter'] ?? '未知'}',
              style: const TextStyle(fontSize: 16)),
          const SizedBox(height: 8),
          Text('学科: ${_subjects[_selectedSubject]!['name']}',
              style: const TextStyle(fontSize: 16)),
          const SizedBox(height: 16),
          const Text(
            '点击开始学习该知识点',
            style: TextStyle(color: Colors.grey),
          ),
          const SizedBox(height: 16),
          SizedBox(
            width: double.infinity,
            child: ElevatedButton(
              onPressed: () {
                Navigator.pop(context);
              },
              child: const Text('开始学习'),
            ),
          ),
        ],
      ),
    );
  }
}
