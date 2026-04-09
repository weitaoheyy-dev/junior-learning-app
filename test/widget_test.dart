import 'package:flutter_test/flutter_test.dart';

import 'package:junior_learning_app/main.dart';

void main() {
  testWidgets('App loads successfully', (WidgetTester tester) async {
    await tester.pumpWidget(const JuniorLearningApp());
    expect(find.text('初中个性化学习'), findsAny);
  });
}
