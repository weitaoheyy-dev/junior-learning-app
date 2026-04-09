import 'package:flutter/material.dart';
import '../services/api_service.dart';
import '../services/config_service.dart';

class ProgressScreen extends StatefulWidget {
  const ProgressScreen({Key? key}) : super(key: key);

  @override
  State<ProgressScreen> createState() => _ProgressScreenState();
}

class _ProgressScreenState extends State<ProgressScreen> {
  List<dynamic> _assessments = [];
  Map<String, dynamic> _zoneStats = {};
  bool _isLoading = true;

  @override
  void initState() {
    super.initState();
    _loadProgressData();
  }

  Future<void> _loadProgressData() async {
    setState(() => _isLoading = true);

    try {
      final config = await ConfigService.getConfig();
      final userId = config['userId']?.toString() ?? '1';

      final result = await ApiService.getUserAbility(userId);

      if (result['success'] == true) {
        setState(() {
          _assessments = result['data']['assessments'] ?? [];
          _zoneStats = result['data']['zoneStats'] ?? {};
        });
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('加载数据失败: $e')),
        );
      }
    } finally {
      setState(() => _isLoading = false);
    }
  }

  Color _getZoneColor(String zone) {
    switch (zone) {
      case 'comfort':
        return Colors.green;
      case 'zpd':
        return Colors.orange;
      case 'panic':
        return Colors.red;
      default:
        return Colors.grey;
    }
  }

  String _getZoneText(String zone) {
    switch (zone) {
      case 'comfort':
        return '舒适区';
      case 'zpd':
        return '最近发展区';
      case 'panic':
        return '恐慌区';
      default:
        return '未知';
    }
  }

  String _getSubjectName(String subject) {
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
        return subject;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('能力成长'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _loadProgressData,
          ),
        ],
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : SingleChildScrollView(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // 总览卡片
                  _buildOverviewCard(),
                  const SizedBox(height: 24),

                  // 最近发展区知识点
                  const Text(
                    '重点提升',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 12),
                  _buildZpdSection(),
                  const SizedBox(height: 24),

                  // 所有知识点
                  const Text(
                    '所有知识点',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 12),
                  _buildAllKnowledgePoints(),
                ],
              ),
            ),
    );
  }

  Widget _buildOverviewCard() {
    return Card(
      color: Colors.blue[50],
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              '学习概览',
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 16),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceAround,
              children: [
                _buildStatItem(
                  '舒适区',
                  '${_zoneStats['comfort'] ?? 0}',
                  Colors.green,
                ),
                _buildStatItem(
                  '最近发展区',
                  '${_zoneStats['zpd'] ?? 0}',
                  Colors.orange,
                ),
                _buildStatItem(
                  '恐慌区',
                  '${_zoneStats['panic'] ?? 0}',
                  Colors.red,
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildStatItem(String label, String value, Color color) {
    return Column(
      children: [
        Text(
          value,
          style: TextStyle(
            fontSize: 24,
            fontWeight: FontWeight.bold,
            color: color,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          label,
          style: TextStyle(
            fontSize: 14,
            color: Colors.grey[600],
          ),
        ),
      ],
    );
  }

  Widget _buildZpdSection() {
    final zpdItems =
        _assessments.where((a) => a['ability_zone'] == 'zpd').toList();

    if (zpdItems.isEmpty) {
      return const Card(
        child: Padding(
          padding: EdgeInsets.all(16),
          child: Text('暂无最近发展区知识点，开始学习后会自动分析'),
        ),
      );
    }

    return Column(
      children: zpdItems
          .map((item) => _buildKnowledgeCard(item, highlight: true))
          .toList(),
    );
  }

  Widget _buildAllKnowledgePoints() {
    if (_assessments.isEmpty) {
      return const Card(
        child: Padding(
          padding: EdgeInsets.all(32),
          child: Center(
            child: Text(
              '暂无学习数据\n开始做题后会自动记录你的学习情况',
              textAlign: TextAlign.center,
            ),
          ),
        ),
      );
    }

    return Column(
      children: _assessments.map((item) => _buildKnowledgeCard(item)).toList(),
    );
  }

  Widget _buildKnowledgeCard(Map<String, dynamic> item,
      {bool highlight = false}) {
    final correctRate = (item['correct_rate'] ?? 0).toDouble();
    final zone = item['ability_zone'] ?? 'comfort';
    final kpName = item['kp_name'] ?? '未知知识点';
    final subject = item['subject'] ?? '';
    final chainBreakTimes = item['chain_break_times'] ?? 0;

    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      color: highlight ? Colors.orange[50] : null,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    kpName,
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
                if (highlight)
                  Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    decoration: BoxDecoration(
                      color: Colors.orange,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Text(
                      '重点提升',
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: 12,
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: _getZoneColor(zone).withOpacity(0.1),
                    borderRadius: BorderRadius.circular(4),
                  ),
                  child: Text(
                    _getZoneText(zone),
                    style: TextStyle(
                      color: _getZoneColor(zone),
                      fontSize: 12,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                if (subject.isNotEmpty)
                  Text(
                    _getSubjectName(subject),
                    style: TextStyle(
                      color: Colors.grey[600],
                      fontSize: 12,
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                const Text('正确率: '),
                Expanded(
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(4),
                    child: LinearProgressIndicator(
                      value: correctRate / 100,
                      backgroundColor: Colors.grey[200],
                      valueColor: AlwaysStoppedAnimation<Color>(
                        _getZoneColor(zone),
                      ),
                      minHeight: 8,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Text(
                  '${correctRate.toStringAsFixed(0)}%',
                  style: TextStyle(
                    fontWeight: FontWeight.bold,
                    color: _getZoneColor(zone),
                  ),
                ),
              ],
            ),
            if (chainBreakTimes > 0) ...[
              const SizedBox(height: 8),
              Text(
                '断链次数: $chainBreakTimes',
                style: TextStyle(
                  color: Colors.grey[600],
                  fontSize: 12,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
