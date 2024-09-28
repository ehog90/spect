using SpectBackend.Entities.Mongo;

namespace SpectBackend.Entities.Intermediate
{
    public class QuestionAndAnswer
    {
        public Comment Question { get; }
        public Comment Answer { get; }

        public QuestionAndAnswer(Comment question, Comment answer)
        {
            Question = question;
            Answer = answer;
        }
    }
}