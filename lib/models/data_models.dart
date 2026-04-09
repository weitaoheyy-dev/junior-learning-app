class SessionModel {
  final String id;
  final String content;
  final bool isUser;
  final DateTime timestamp;

  SessionModel({
    required this.id,
    required this.content,
    required this.isUser,
    required this.timestamp,
  });
}

class KnowledgePoint {
  final String id;
  final String name;
  final String subject;
  final String grade;
  final String chapter;
  final double correctRate;
  final int chainBreakTimes;
  final String abilityZone; // comfort, zpd, panic

  KnowledgePoint({
    required this.id,
    required this.name,
    required this.subject,
    required this.grade,
    required this.chapter,
    required this.correctRate,
    required this.chainBreakTimes,
    required this.abilityZone,
  });
}

class InteractionRecord {
  final String id;
  final String sessionId;
  final String userId;
  final String kpId;
  final String studentInput;
  final String aiResponse;
  final bool isCorrect;
  final bool chainBreak;
  final String abilityZone;
  final int tokenConsume;
  final DateTime createTime;

  InteractionRecord({
    required this.id,
    required this.sessionId,
    required this.userId,
    required this.kpId,
    required this.studentInput,
    required this.aiResponse,
    required this.isCorrect,
    required this.chainBreak,
    required this.abilityZone,
    required this.tokenConsume,
    required this.createTime,
  });
}