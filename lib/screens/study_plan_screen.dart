import 'package:flutter/material.dart';
import '../services/api_service.dart';
import '../services/config_service.dart';

class StudyPlanScreen extends StatefulWidget {
  const StudyPlanScreen({super.key});

  @override
  State<StudyPlanScreen> createState() => _StudyPlanScreenState();
}

class _StudyPlanScreenState extends State<StudyPlanScreen> {
  List<dynamic> _plans = [];
  bool _isLoading = true;
  Map<String, dynamic> _recommendations = {};

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() => _isLoading = true);

    try {
      final config = await ConfigService.getConfig();
      final userId = config['userId']?.toString() ?? '1';

      // 并行加载计划和推荐
      final results = await Future.wait([
        ApiService.getStudyPlans(userId),
        ApiService.getLearningProfile(userId),
      ]);

      if (results[0]['success'] == true) {
        setState(() {
          _plans = results[0]['data'] ?? [];
        });
      }

      if (results[1]['success'] == true) {
        setState(() {
          _recommendations = results[1]['data'] ?? {};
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

  Future<void> _createPlan() async {
    final nameController = TextEditingController();
    int selectedDuration = 30;

    final result = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('创建学习计划'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: nameController,
              decoration: const InputDecoration(
                labelText: '计划名称',
                hintText: '例如：今日数学练习',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 16),
            DropdownButtonFormField<int>(
              value: selectedDuration,
              decoration: const InputDecoration(
                labelText: '学习时长',
                border: OutlineInputBorder(),
              ),
              items: const [
                DropdownMenuItem(value: 10, child: Text('10分钟')),
                DropdownMenuItem(value: 15, child: Text('15分钟')),
                DropdownMenuItem(value: 20, child: Text('20分钟')),
                DropdownMenuItem(value: 30, child: Text('30分钟')),
                DropdownMenuItem(value: 45, child: Text('45分钟')),
                DropdownMenuItem(value: 60, child: Text('60分钟')),
              ],
              onChanged: (value) {
                selectedDuration = value!;
              },
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('取消'),
          ),
          ElevatedButton(
            onPressed: () {
              if (nameController.text.isNotEmpty) {
                Navigator.pop(context, {
                  'name': nameController.text,
                  'duration': selectedDuration,
                });
              }
            },
            child: const Text('创建'),
          ),
        ],
      ),
    );

    if (result != null) {
      try {
        final config = await ConfigService.getConfig();
        final userId = config['userId']?.toString() ?? '1';

        final createResult = await ApiService.createStudyPlan(
          userId,
          result['name'],
          result['duration'],
        );

        if (createResult['success'] == true) {
          _loadData();
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(content: Text('计划创建成功')),
            );
          }
        }
      } catch (e) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('创建失败: $e')),
          );
        }
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('学习计划'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _loadData,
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
                  // 智能推荐区域
                  if (_recommendations.isNotEmpty) ...[
                    const Text(
                      '智能推荐',
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const SizedBox(height: 12),
                    _buildRecommendationCard(),
                    const SizedBox(height: 24),
                  ],

                  // 我的学习计划
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        '我的学习计划',
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      ElevatedButton.icon(
                        onPressed: _createPlan,
                        icon: const Icon(Icons.add),
                        label: const Text('新建'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),

                  if (_plans.isEmpty)
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(32),
                        child: Center(
                          child: Column(
                            children: [
                              Icon(
                                Icons.schedule,
                                size: 64,
                                color: Colors.grey[400],
                              ),
                              const SizedBox(height: 16),
                              Text(
                                '暂无学习计划',
                                style: TextStyle(
                                  fontSize: 16,
                                  color: Colors.grey[600],
                                ),
                              ),
                              const SizedBox(height: 8),
                              Text(
                                '点击上方"新建"按钮创建你的第一个学习计划',
                                style: TextStyle(
                                  fontSize: 14,
                                  color: Colors.grey[500],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    )
                  else
                    ..._plans.map((plan) => _buildPlanCard(plan)),
                ],
              ),
            ),
      floatingActionButton: FloatingActionButton(
        onPressed: _createPlan,
        child: const Icon(Icons.add),
      ),
    );
  }

  Widget _buildRecommendationCard() {
    final recommendations = _recommendations['recommendations'] ?? {};

    return Card(
      color: Colors.blue[50],
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(Icons.lightbulb, color: Colors.blue[700]),
                const SizedBox(width: 8),
                Text(
                  '基于你的学习情况，建议练习：',
                  style: TextStyle(
                    fontWeight: FontWeight.bold,
                    color: Colors.blue[700],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            if (recommendations['practice'] != null)
              ...List<Widget>.from(
                (recommendations['practice'] as List)
                    .take(3)
                    .map((item) => Padding(
                          padding: const EdgeInsets.symmetric(vertical: 4),
                          child: Row(
                            children: [
                              Icon(Icons.circle,
                                  size: 8, color: Colors.blue[700]),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  '${item['kpName']} (${item['subject']})',
                                  style: const TextStyle(fontSize: 14),
                                ),
                              ),
                            ],
                          ),
                        )),
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildPlanCard(Map<String, dynamic> plan) {
    final isActive = plan['status'] == 'active';
    final duration = plan['duration_minutes'] ?? 0;

    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: ListTile(
        leading: CircleAvatar(
          backgroundColor: isActive ? Colors.green : Colors.grey,
          child: Icon(
            isActive ? Icons.play_arrow : Icons.check,
            color: Colors.white,
          ),
        ),
        title: Text(
          plan['plan_name'] ?? '未命名计划',
          style: const TextStyle(fontWeight: FontWeight.bold),
        ),
        subtitle: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('时长: $duration分钟'),
            if (plan['create_time'] != null)
              Text(
                '创建: ${plan['create_time'].toString().substring(0, 10)}',
                style: TextStyle(fontSize: 12, color: Colors.grey[600]),
              ),
          ],
        ),
        trailing: isActive
            ? ElevatedButton(
                onPressed: () {
                  // 开始学习
                },
                child: const Text('开始'),
              )
            : const Icon(Icons.check_circle, color: Colors.green),
      ),
    );
  }
}
